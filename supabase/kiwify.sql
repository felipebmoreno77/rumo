-- Pagamentos externos ficam separados do Pix manual e das 24 horas.
create schema rumo_billing;
revoke all on schema rumo_billing from public,anon,authenticated;
grant usage on schema rumo_billing to anon;
create table rumo_billing.config(
 singleton boolean primary key default true check(singleton),
 product_id uuid not null,
 amount_cents integer not null check(amount_cents>0),
 test_email_hash bytea,
 test_only boolean not null default true
);
insert into rumo_billing.config(product_id,amount_cents)
 values('b42fa130-f97b-11f1-9c73-a197a17cb30a',590);
create table rumo_billing.sales(
 order_id uuid primary key,
 email_hash bytea,
 account_id uuid references auth.users(id) on delete set null,
 paid_at timestamptz,
 revoked_at timestamptz,
 state text not null check(state in ('paid','refunded','chargedback')),
 amount_cents integer,
 check(state<>'paid' or (paid_at is not null and email_hash is not null and amount_cents>0))
);
create index billing_user on rumo_billing.sales(account_id) where state='paid';
create index billing_email on rumo_billing.sales(email_hash) where account_id is null and state='paid';
alter table rumo_billing.config enable row level security;
alter table rumo_billing.sales enable row level security;
revoke all on all tables in schema rumo_billing from public,anon,authenticated;
-- O token fica exclusivamente no Vault. Não registrar o payload nem o token.
create function rumo_billing.receive(p_raw text,p_signature text) returns text
language plpgsql security definer set search_path='' as $fn$
declare
 secret text; expected bytea; nonce bytea; evt jsonb; cfg rumo_billing.config;
 oid uuid; kind text; st text; mail text; hashed bytea; cents text;
begin
 if p_raw is null or octet_length(p_raw)>65536 or p_signature is null or p_signature !~ '^[0-9a-f]{40}$' then return 'unauthorized'; end if;
 select decrypted_secret into secret from vault.decrypted_secrets where name='rumo_kiwify_webhook';
 if coalesce(length(secret),0)<16 then return 'unconfigured'; end if;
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
 return 'recorded';
end $fn$;
revoke all on function rumo_billing.receive(text,text) from public,authenticated,anon;
grant execute on function rumo_billing.receive(text,text) to anon;
create function public.rumo_kiwify(p_raw text,p_signature text) returns text
language sql security invoker set search_path='' as $fn$
 select rumo_billing.receive(p_raw,p_signature)
$fn$;
revoke all on function public.rumo_kiwify(text,text) from public,authenticated,anon;
grant execute on function public.rumo_kiwify(text,text) to anon;

-- A função original continua validando a sessão, a conta e as permissões.
alter function rumo_private.license(text,jsonb) rename to license_manual;
revoke all on function rumo_private.license_manual(text,jsonb) from public,authenticated,anon;
create function rumo_private.license(p_action text,p_data jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $fn$
declare result jsonb; uid uuid:=auth.uid(); paid timestamptz; hashed bytea;
begin
 if p_action in ('status','start','create') then
  result:=rumo_private.license_manual('status',p_data);
  if result->>'state' not in ('admin','lifetime') then
   select extensions.digest(lower(u.email),'sha256') into hashed from auth.users u
    where u.id=uid and u.email_confirmed_at is not null and u.deleted_at is null;
   update rumo_billing.sales set account_id=uid where account_id is null and state='paid' and email_hash=hashed;
   select min(paid_at) into paid from rumo_billing.sales where account_id=uid and state='paid';
   if paid is not null then
    if p_action='create' then raise exception 'Seu acesso já está liberado.';end if;
    return result || jsonb_build_object('allowed',true,'state','lifetime','lifetimeAt',paid,'order',null,'pix',null);
   end if;
  end if;
  if p_action='status' then return result;end if;
 end if;
 return rumo_private.license_manual(p_action,p_data);
end $fn$;
revoke all on function rumo_private.license(text,jsonb) from public,anon;
grant execute on function rumo_private.license(text,jsonb) to authenticated;
notify pgrst,'reload schema';
