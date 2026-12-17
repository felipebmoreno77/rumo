-- Aplicar somente após o checkout público do produto cobrar R$ 19,90.
-- O preço validado pelo webhook deve ser o mesmo exibido na vitrine.
update rumo_billing.config
set amount_cents=1990, test_only=false
where singleton and product_id='b42fa130-f97b-11f1-9c73-a197a17cb30a';
