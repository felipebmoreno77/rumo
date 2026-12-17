-- Ativa a liberação pela compra assinada da Kiwify sem apagar pedidos Pix antigos.
-- Código enviado ao endereço da compra prova a posse antes do vínculo.
create function public.rumo_link_purchase(destination uuid) returns boolean
language plpgsql security definer set search_path='' as $fn$
declare buyer_email text; changed integer;
begin
 if auth.uid() is null or not exists(
  select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr','[]'::jsonb)) method
  where method->>'method'='otp' and (method->>'timestamp')::bigint>=extract(epoch from now())-300
 ) then return false;end if;
 select lower(email) into buyer_email from auth.users
  where id=auth.uid() and email_confirmed_at is not null and deleted_at is null;
 if buyer_email is null or not exists(select 1 from auth.users
  where id=destination and email_confirmed_at is not null and deleted_at is null) then return false;end if;
 update rumo_billing.sales set account_id=destination
  where state='paid' and email_hash=extensions.digest(buyer_email,'sha256')
  and (account_id is null or account_id in (auth.uid(),destination));
 get diagnostics changed=row_count;
 return changed>0;
end $fn$;
revoke all on function public.rumo_link_purchase(uuid) from public,anon;
grant execute on function public.rumo_link_purchase(uuid) to authenticated;

-- O checkout antigo deixa de criar novos pedidos Pix manuais.
create or replace function rumo_private.license(p_action text,p_data jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $fn$
declare result jsonb; uid uuid:=auth.uid(); paid timestamptz; hashed bytea; checkout_open boolean; checkout_cents integer; pilot boolean;
begin
 if p_action in ('create','report') then raise exception 'Novas compras são feitas pela Kiwify.';end if;
 if p_action in ('status','start') then
  result:=rumo_private.license_manual('status',p_data);
  if result->>'state' not in ('admin','lifetime') then
   select extensions.digest(lower(u.email),'sha256') into hashed from auth.users u
    where u.id=uid and u.email_confirmed_at is not null and u.deleted_at is null;
   select c.amount_cents,c.test_only,(not c.test_only or c.test_email_hash=hashed)
    into checkout_cents,pilot,checkout_open from rumo_billing.config c where c.singleton;
   update rumo_billing.sales set account_id=uid where account_id is null and state='paid' and email_hash=hashed;
   select min(paid_at) into paid from rumo_billing.sales where account_id=uid and state='paid';
   if paid is not null then
    return (result - 'pix' - 'order') || jsonb_build_object('allowed',true,'state','lifetime','lifetimeAt',paid);
   end if;
  end if;
  if p_action='status' then return (result - 'pix') || jsonb_build_object(
   'checkoutOpen',coalesce(checkout_open,false),'checkoutAmountCents',checkout_cents,
   'checkoutPilot',coalesce(pilot,false),'checkoutUrl',case when checkout_open then 'https://pay.kiwify.com.br/lbGVFFh' end);end if;
 end if;
 return rumo_private.license_manual(p_action,p_data);
end $fn$;
notify pgrst,'reload schema';
