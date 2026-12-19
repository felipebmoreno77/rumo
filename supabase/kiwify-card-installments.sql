-- No parcelamento comum, a Kiwify aprova o pedido inteiro quando o cartão é
-- autorizado. charge_amount pode incluir o acréscimo do parcelamento; o preço
-- do Rumo permanece em product_base_price. Acesso começa no order_approved.
create or replace function rumo_billing.receive(p_raw text,p_signature text) returns text
language plpgsql security definer set search_path='' as $fn$
declare
 secret text; expected bytea; nonce bytea; evt jsonb; cfg rumo_billing.config;
 oid uuid; kind text; st text; mail text; hashed bytea; charged text; base_price text;
begin
 if p_raw is null or octet_length(p_raw)>65536 or p_signature is null or p_signature !~ '^[0-9a-f]{40}$' then return 'unauthorized'; end if;
 select decrypted_secret into secret from vault.decrypted_secrets where name='rumo_kiwify_webhook';
 if secret is null or secret='' then return 'unconfigured'; end if;
 expected:=extensions.hmac(convert_to(p_raw,'UTF8'),convert_to(secret,'UTF8'),'sha1');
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
 if (kind='order_refunded' and st='refunded') or (kind='chargeback' and st='chargedback') then
  insert into rumo_billing.sales as s(order_id,state,revoked_at) values(oid,st,now())
  on conflict(order_id) do update set state=excluded.state,revoked_at=now() where s.state='paid';
 elsif kind='order_approved' and st='paid' then
  mail:=lower(btrim(evt#>>'{Customer,email}'));
  charged:=evt#>>'{Commissions,charge_amount}';
  base_price:=evt#>>'{Commissions,product_base_price}';
  if mail is null or length(mail)>254 or mail !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    or coalesce(evt#>>'{Commissions,currency}',evt->>'currency','BRL')<>'BRL'
    or coalesce(evt#>>'{Commissions,product_base_price_currency}','BRL')<>'BRL' then return 'invalid'; end if;
  if charged is null or charged !~ '^[0-9]{1,10}$' then return 'invalid'; end if;
  if base_price is null then
   -- Compatibilidade com notificações antigas sem preço base: só à vista.
   if charged is distinct from cfg.amount_cents::text then return 'invalid'; end if;
  elsif base_price is distinct from cfg.amount_cents::text then return 'invalid'; end if;
  if charged::bigint<cfg.amount_cents then return 'invalid'; end if;
  hashed:=extensions.digest(mail,'sha256');
  if cfg.test_only and hashed is distinct from cfg.test_email_hash then return 'restricted'; end if;
  insert into rumo_billing.sales(order_id,email_hash,account_id,state,amount_cents,paid_at)
   values(oid,hashed,(select u.id from auth.users u where lower(u.email)=mail and u.email_confirmed_at is not null
     and u.deleted_at is null and not coalesce(u.is_anonymous,false) limit 1),'paid',cfg.amount_cents,now())
   on conflict(order_id) do nothing;
 else return 'ignored'; end if;
 if not found then return 'duplicate'; end if;
 return 'recorded';
end $fn$;
revoke all on function rumo_billing.receive(text,text) from public,authenticated,anon;
grant execute on function rumo_billing.receive(text,text) to anon;
