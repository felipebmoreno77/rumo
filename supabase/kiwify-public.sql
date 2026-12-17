-- Aplicar sobre o piloto. Preserva o preço e a restrição até a decisão comercial.
create table rumo_billing.receipts(
 order_id uuid primary key,buyer_email text,amount_cents integer,created_at timestamptz not null default now()
);
alter table rumo_billing.receipts enable row level security;
revoke all on rumo_billing.receipts from public,anon,authenticated;
create or replace function rumo_billing.receive(p_raw text,p_signature text) returns text
language plpgsql security definer set search_path='' as $fn$
declare
 secret text; expected bytea; nonce bytea; evt jsonb; cfg rumo_billing.config;
 oid uuid; kind text; st text; mail text; hashed bytea; cents text;
begin
 if p_raw is null or octet_length(p_raw)>65536 or p_signature is null or p_signature !~ '^[0-9a-f]{40}$' then return 'unauthorized'; end if;
 select decrypted_secret into secret from vault.decrypted_secrets where name='rumo_kiwify_webhook';
 if coalesce(length(secret),0)=0 then return 'unconfigured'; end if;
 expected:=extensions.hmac(convert_to(p_raw,'UTF8'),convert_to(secret,'UTF8'),'sha1');
 -- Compare MACs blinded with a fresh random key to avoid prefix timing leakage.
 nonce:=extensions.gen_random_bytes(32);
 if extensions.hmac(expected,nonce,'sha256')<>extensions.hmac(decode(p_signature,'hex'),nonce,'sha256') then return 'unauthorized'; end if;
 begin
  evt:=p_raw::jsonb;
  oid:=(evt->>'order_id')::uuid;
 exception when data_exception then return 'invalid';end;
 select * into strict cfg from rumo_billing.config where singleton;
 kind:=evt->>'webhook_event_type'; st:=evt->>'order_status';
 if evt#>>'{Product,product_id}' is distinct from cfg.product_id::text then return 'ignored'; end if;
 if oid is null then return 'invalid'; end if;
 if kind not in ('order_approved','order_refunded','chargeback','pix_created','billet_created') or kind is null then return 'ignored';end if;
 mail:=lower(btrim(evt#>>'{Customer,email}'));
 cents:=evt#>>'{Commissions,charge_amount}';
 if cfg.test_only and kind in ('pix_created','billet_created') and extensions.digest(mail,'sha256') is distinct from cfg.test_email_hash then return 'restricted';end if;
 if kind in ('pix_created','billet_created') and st='waiting_payment' then
  if cents is distinct from cfg.amount_cents::text then return 'invalid';end if;
  insert into rumo_billing.receipts(order_id,buyer_email,amount_cents) values(oid,mail,cfg.amount_cents) on conflict do nothing;
  if found then return 'recorded';end if;return 'duplicate';
 end if;
 if (kind='order_refunded' and st='refunded') or (kind='chargeback' and st='chargedback') then
  -- Mesmo uma reversão que chega antes da aprovação impede reativação por replay.
  insert into rumo_billing.sales as s(order_id,state,revoked_at) values(oid,st,now())
  on conflict(order_id) do update set state=excluded.state,revoked_at=now() where s.state='paid';
 elsif kind='order_approved' and st='paid' then
  mail:=lower(btrim(evt#>>'{Customer,email}'));
  cents:=evt#>>'{Commissions,charge_amount}';
  if mail is null or length(mail)>254 or mail !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    or cents is distinct from cfg.amount_cents::text
    or coalesce(evt#>>'{Commissions,currency}',evt->>'currency','BRL')<>'BRL' then return 'invalid'; end if;
  hashed:=extensions.digest(mail,'sha256');
  if cfg.test_only and hashed is distinct from cfg.test_email_hash then return 'restricted'; end if;
  insert into rumo_billing.sales(order_id,email_hash,account_id,state,amount_cents,paid_at)
   values(oid,hashed,(select u.id from auth.users u where lower(u.email)=mail and u.email_confirmed_at is not null
     and u.deleted_at is null and not coalesce(u.is_anonymous,false) limit 1),'paid',cfg.amount_cents,now())
   on conflict(order_id) do nothing;
 else return 'ignored'; end if;
 if not found then return 'duplicate'; end if;
 insert into rumo_billing.receipts as r(order_id,buyer_email,amount_cents) values(oid,mail,case when cents~'^[0-9]{1,8}$' then cents::integer end)
 on conflict(order_id) do update set buyer_email=coalesce(r.buyer_email,excluded.buyer_email),amount_cents=coalesce(r.amount_cents,excluded.amount_cents);
 return 'recorded';
end $fn$;

-- A API recebe um token de sessão temporário após confirmar o OTP da caixa de entrada.
create function public.rumo_link_purchase(destination uuid) returns boolean language plpgsql security definer set search_path='' as $$
declare buyer auth.users; changed integer;
begin
 if not exists(select from jsonb_array_elements(auth.jwt()->'amr') method
   where method->>'method'='otp' and (method->>'timestamp')::bigint>=extract(epoch from now())-300) then return false;end if;
 select * into strict buyer from auth.users where id=auth.uid() and email_confirmed_at is not null and deleted_at is null;
 if not exists(select from auth.users where id=destination and email_confirmed_at is not null and deleted_at is null) then return false;end if;
 update rumo_billing.sales set account_id=destination where state='paid' and email_hash=extensions.digest(lower(btrim(buyer.email)),'sha256')
 and (account_id is null or account_id in (buyer.id,destination));
 get diagnostics changed=row_count;
 return changed>0;
end $$;
revoke all on function public.rumo_link_purchase(uuid) from public,anon;
grant execute on function public.rumo_link_purchase(uuid) to authenticated;
alter function rumo_private.license(text,jsonb) rename to license_pilot;
revoke all on function rumo_private.license_pilot(text,jsonb) from authenticated,anon,public;
create function rumo_private.license(p_action text,p_data jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare page_no integer;
begin
 if p_action in ('create','report') then raise exception 'Compras novas são feitas pela Kiwify.';end if;
 if p_action='sales' then
  if coalesce(rumo_private.license_manual('status','{}')->>'state','')<>'admin' then raise insufficient_privilege;end if;
  page_no:=greatest(0,least(100000,coalesce((p_data->>'page')::integer,0)));
  return jsonb_build_object('orders',(select coalesce(jsonb_agg(to_jsonb(rows)),'[]'::jsonb) from (
   select coalesce(s.order_id,r.order_id) id,coalesce(r.created_at,s.paid_at,s.revoked_at) created_at,
   r.buyer_email,coalesce(r.amount_cents,s.amount_cents) amount_cents,u.email linked_email,
   case when s.state='paid' and s.account_id is not null then 'liberado' when s.state='paid' then 'pago'
   when s.state='refunded' then 'reembolsado' when s.state='chargedback' then 'contestado' else 'aguardando' end status
   from rumo_billing.receipts r full join rumo_billing.sales s using(order_id) left join auth.users u on u.id=s.account_id
   order by created_at desc,id limit 20 offset page_no*20) rows));
 end if;
 return rumo_private.license_pilot(p_action,p_data);
end $$;
revoke all on function rumo_private.license(text,jsonb) from public,anon;
grant execute on function rumo_private.license(text,jsonb) to authenticated;
create or replace function public.rumo_license(p_action text,p_data jsonb default '{}'::jsonb) returns jsonb language sql security invoker set search_path='' as $$select rumo_private.license(p_action,p_data)$$;
notify pgrst,'reload schema';
-- Envio após a gravação da venda; uma falha no correio não desfaz a licença.
alter table rumo_billing.receipts add column instructions_sent_at timestamptz;
create or replace function public.rumo_kiwify(p_raw text,p_signature text) returns text
language plpgsql security definer set search_path='' as $$
declare outcome text; event jsonb;
begin
 outcome:=rumo_billing.receive(p_raw,p_signature);
 if outcome in ('duplicate','recorded') then
  event:=p_raw::jsonb;
  if event->>'webhook_event_type'='order_approved' and exists(
   select from rumo_billing.sales s join rumo_billing.receipts r using(order_id)
   where s.order_id=(event->>'order_id')::uuid and s.state='paid' and r.instructions_sent_at is null
   and r.buyer_email=lower(btrim(event#>>'{Customer,email}'))
  ) then return 'notify';end if;
 end if;
 return outcome;
end $$;
-- O Worker assina a confirmação com uma chave de serviço separada, nunca no navegador.
create function public.rumo_receipt_sent(oid uuid,proof text) returns boolean language plpgsql security definer set search_path='' as $$
declare secret text;
begin
 select decrypted_secret into secret from vault.decrypted_secrets where name='rumo_receipt_ack';
 if length(coalesce(secret,''))<32 or proof is distinct from encode(extensions.hmac(oid::text,secret,'sha256'),'hex') then return false;end if;
 update rumo_billing.receipts set instructions_sent_at=coalesce(instructions_sent_at,now()) where order_id=oid;
 return found;
end $$;
revoke all on function public.rumo_receipt_sent(uuid,text) from public,authenticated;
grant execute on function public.rumo_receipt_sent(uuid,text) to anon;
