# Rumo e Kiwify

O piloto usa o checkout externo lbGVFFh. A vitrine e a cobrança manual de R$ 19,90 continuam independentes. O preço de teste é R$ 5,90. Não divulgar o checkout de teste. A restrição de e-mail no Rumo não impede a Kiwify de cobrar outra pessoa.

## Recebimento

Em Apps > Webhooks na Kiwify, selecione somente o Rumo, os eventos de compra aprovada, compra reembolsada e chargeback e a URL https://rumolearn.com.br/api/kiwify/webhook. Use o mesmo token longo e aleatório do segredo rumo_kiwify_webhook no Supabase Vault. Nunca compartilhe o valor em chamados, capturas ou no repositório.

O Worker limita o corpo a 64 KiB e encaminha o texto UTF-8 original e a assinatura ao RPC rumo_kiwify. O banco valida o HMAC-SHA1 antes de interpretar o JSON, conforme https://docs.kiwify.com.br/api-reference/webhooks/receiving.md. Não persistir o corpo. Vendas e estornos ficam em rumo_billing.sales, separados do Pix manual. O acesso é reconhecido na consulta da licença com sessão confirmada. O e-mail do comprador precisa ser o da conta do app. Para compras antes do cadastro, o vínculo ocorre na primeira consulta após confirmar o endereço.

## Verificação

Use Testar Webhook com evento de compra aprovada e confira Ver logs. Um produto fictício retorna 200 ignored. Isso valida a comunicação e a assinatura, sem liberar acesso. restricted indica conta fora do piloto. recorded confirma registro, duplicate indica reenvio sem nova alteração. 401 indica assinatura inválida. Em caso de 422 confira os campos do pedido e o valor. Em caso de 503 confira Vault, RPC e disponibilidade do banco. Após corrigir, reenvie nos logs.

Para uma instalação nova, aplicar supabase/kiwify.sql uma vez sobre a licença existente. Definir o token no Vault e o hash SHA-256 do e-mail confirmado em minúsculas em rumo_billing.config. A configuração padrão bloqueia todas as aprovações até definir o hash. A migração do piloto já define a conta e cria o segredo no projeto de produção. Os testes SQL são anteriores à instalação do segredo e usam dados descartáveis.

Antes de vendas públicas, validar o preço real e o produto, aprovações e reversões e conferir o histórico do piloto. Alterar a configuração do servidor e integrar o botão na vitrine apenas após aprovação. Não liberar por redirecionamento do checkout.
