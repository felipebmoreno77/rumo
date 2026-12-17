-- A Kiwify pode fornecer um token mais curto. Exigir 16 caracteres
-- rejeitava notificações legítimas antes de verificar a assinatura.
-- Mantemos a exigência de token não vazio e a comparação HMAC.
create or replace function rumo_billing.receive(p_raw text,p_signature text) returns text
language plpgsql security definer set search_path='' as $fn$
declare
 secret text; expected bytea; nonce bytea; evt jsonb; cfg rumo_billing.config;
 oid uuid; kind text; st text; mail text; hashed bytea; cents text;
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
