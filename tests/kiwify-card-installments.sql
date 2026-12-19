-- Teste transacional: nenhuma compra fictícia ou log permanece no banco.
do $tests$
declare
 secret text; oid uuid:=gen_random_uuid(); payload text; signature text; event jsonb; result text;
begin
 select decrypted_secret into secret from vault.decrypted_secrets where name='rumo_kiwify_webhook';
 if secret is null then raise exception 'Token do webhook ausente'; end if;
 if not exists(select 1 from rumo_billing.config where singleton and amount_cents=4990 and not test_only) then
  raise exception 'Preço do Rumo não está em R$ 49,90';
 end if;
 event:=jsonb_build_object('order_id',oid,'order_status','paid','webhook_event_type','order_approved',
  'payment_method','credit_card','installments',2,
  'Product',jsonb_build_object('product_id','b42fa130-f97b-11f1-9c73-a197a17cb30a'),
  'Customer',jsonb_build_object('email','teste-parcelamento@example.invalid'),
  'Commissions',jsonb_build_object('charge_amount',5265,'currency','BRL',
   'product_base_price',4990,'product_base_price_currency','BRL'));
 payload:=event::text;
 signature:=encode(extensions.hmac(convert_to(payload,'UTF8'),convert_to(secret,'UTF8'),'sha1'),'hex');
 result:=public.rumo_kiwify(payload,signature);
 if result<>'recorded' then raise exception 'Compra em 2x: %',result; end if;
 if not exists(select 1 from rumo_billing.sales where order_id=oid and state='paid' and amount_cents=4990) then
  raise exception 'Acesso não foi registrado após aprovação';
 end if;
 if public.rumo_kiwify(payload,signature)<>'duplicate' then raise exception 'Webhook repetido duplicou compra'; end if;
 event:=event||jsonb_build_object('order_id',gen_random_uuid(),
  'Commissions',jsonb_build_object('charge_amount',5265,'currency','BRL',
   'product_base_price',3990,'product_base_price_currency','BRL'));
 payload:=event::text;
 signature:=encode(extensions.hmac(convert_to(payload,'UTF8'),convert_to(secret,'UTF8'),'sha1'),'hex');
 if public.rumo_kiwify(payload,signature)<>'invalid' then raise exception 'Preço base incorreto foi aceito'; end if;
 event:=jsonb_build_object('order_id',oid,'order_status','refunded','webhook_event_type','order_refunded',
  'Product',jsonb_build_object('product_id','b42fa130-f97b-11f1-9c73-a197a17cb30a'));
 payload:=event::text;
 signature:=encode(extensions.hmac(convert_to(payload,'UTF8'),convert_to(secret,'UTF8'),'sha1'),'hex');
 if public.rumo_kiwify(payload,signature)<>'recorded' then raise exception 'Reembolso não revogou acesso'; end if;
 if not exists(select 1 from rumo_billing.sales where order_id=oid and state='refunded') then
  raise exception 'Estado reembolsado ausente';
 end if;
 raise exception using errcode='ZX001',message='Reverter teste';
exception when sqlstate 'ZX001' then null;
end $tests$;
