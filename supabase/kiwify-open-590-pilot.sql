-- O checkout de R$ 5,90 pode ser testado por qualquer conta Rumo.
-- O valor cobrado continua sendo validado pelo webhook; a vitrine avisa
-- que R$ 5,90 e o valor provisório, diferente do preço regular de R$ 19,90.
update rumo_billing.config
set test_only=false
where singleton
  and product_id='b42fa130-f97b-11f1-9c73-a197a17cb30a'
  and amount_cents=590
  and test_only=true;
