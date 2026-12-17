-- Histórico técnico mínimo de notificações autenticadas da Kiwify.
-- Não grava corpo, assinatura, e-mail ou dados de cartão.
create table if not exists rumo_billing.webhook_log (
 id bigint generated always as identity primary key,
 received_at timestamptz not null default now(),
 order_id uuid,
 event_type text,
 payment_state text,
 outcome text not null check(outcome in ('recorded','duplicate','ignored','restricted','invalid'))
);
create index if not exists webhook_log_recent on rumo_billing.webhook_log(received_at desc);
create index if not exists webhook_log_order on rumo_billing.webhook_log(order_id,received_at desc) where order_id is not null;
alter table rumo_billing.webhook_log enable row level security;
revoke all on rumo_billing.webhook_log from public,anon,authenticated;

create or replace function public.rumo_kiwify(p_raw text,p_signature text) returns text
language plpgsql security definer set search_path='' as $fn$
declare result text; event jsonb; event_order uuid;
begin
 result:=rumo_billing.receive(p_raw,p_signature);
 -- Uma assinatura inválida não deve criar linhas nem permitir inundar o histórico.
 if result in ('unauthorized','unconfigured') then return result; end if;
 begin
  event:=p_raw::jsonb;
  if (event->>'order_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
   event_order:=(event->>'order_id')::uuid;
  end if;
 exception when data_exception then
  event:='{}'::jsonb;
  event_order:=null;
 end;
 insert into rumo_billing.webhook_log(order_id,event_type,payment_state,outcome)
 values(event_order,left(event->>'webhook_event_type',40),left(event->>'order_status',40),result);
 return result;
end $fn$;
revoke all on function public.rumo_kiwify(text,text) from public,authenticated,anon;
grant execute on function public.rumo_kiwify(text,text) to anon;
