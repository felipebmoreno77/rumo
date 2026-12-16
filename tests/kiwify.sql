-- Somente em transação isolada e revertida, antes de cadastrar o token real.
do $tests$
declare
 k text:='kiwify-token-de-teste'; oid uuid:=gen_random_uuid(); payload text; resp text;
 e jsonb:=jsonb_build_object('order_id',oid,'order_status','paid','webhook_event_type','order_approved',
 'Product',jsonb_build_object('product_id','b42fa130-f97b-11f1-9c73-a197a17cb30a'),
 'Customer',jsonb_build_object('email','Buyer@example.invalid'),
 'Commissions',jsonb_build_object('charge_amount',590,'currency','BRL'));
 item record;
begin
 perform vault.create_secret(k,'rumo_kiwify_webhook');
 payload:='{"order_id":"9b1c2d3e-0000-4000-8000-000000000001","order_status":"paid","webhook_event_type":"order_approved"}';
 if public.rumo_kiwify(payload,'bf18f352a4f981b91dfa3f6d8742a81080ab8c86')<>'ignored' then raise exception 'vetor oficial'; end if;
 if public.rumo_kiwify(payload||' ','bf18f352a4f981b91dfa3f6d8742a81080ab8c86')<>'unauthorized' then raise exception 'assinatura'; end if;
 update rumo_billing.config set test_only=true,test_email_hash=extensions.digest('buyer@example.invalid','sha256');
 for item in select * from (values
  (e||'{"Product":{}}','ignored'),
  (e||'{"order_status":"waiting_payment"}','ignored'),
  (e||'{"Commissions":{"charge_amount":1}}','invalid'),
  (e||'{"Customer":{"email":"other@example.invalid"}}','restricted'),
  (e,'recorded'),(e,'duplicate'),
  (e||'{"webhook_event_type":"order_refunded","order_status":"refunded"}','recorded'),
  (e,'duplicate'),
  (e||jsonb_build_object('order_id',gen_random_uuid(),'webhook_event_type','chargeback','order_status','chargedback'),'recorded')
 ) cases(body,expected) loop
  payload:=item.body::text;
  resp:=public.rumo_kiwify(payload,encode(extensions.hmac(payload,k,'sha1'),'hex'));
  if resp is distinct from item.expected then raise exception '%, esperado %',resp,item.expected;end if;
 end loop;
 if not exists(select from rumo_billing.sales where order_id=oid and state='refunded') then raise exception 'replay'; end if;
 begin
  perform public.rumo_license('status','{}');
  raise exception 'Sessão ausente';
 exception when insufficient_privilege then null;end;
 raise exception using errcode='ZX001',message='Descartar dados fictícios';
exception when sqlstate 'ZX001' then null;
end $tests$;
