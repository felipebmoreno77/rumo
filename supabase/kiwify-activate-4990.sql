-- Aplicar depois que o checkout do produto Rumo mostrar R$ 49,90.
-- O webhook só libera compras cujo valor corresponde a esta configuração.
update rumo_billing.config
set amount_cents=4990,test_only=false
where singleton
  and product_id='b42fa130-f97b-11f1-9c73-a197a17cb30a'
  and amount_cents=590;
