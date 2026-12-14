# API

- Base: `/api/v1` · Documentação interativa: `/api/docs` (JSON em `/api/docs-json`), ligada por padrão fora de produção (`SWAGGER_ENABLED`).
- Formato: JSON. Corpo máximo: 100 KB.
- Autenticação: `Authorization: Bearer <access token>` (15 min) em todas as rotas, exceto as marcadas como públicas abaixo. Renovação por cookie `opelaris_refresh` (HttpOnly, restrito a `/api/v1/auth`); `refresh` e `logout` exigem o cabeçalho `X-Opelaris-Client: web` (ADR-021/022).

## Padrão de erro

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Alguns dados estão inválidos. Revise os campos indicados.",
    "details": [{ "path": "amountCents", "message": "O valor deve estar em centavos." }]
  }
}
```

| Status | Código                                   | Quando                                                                            |
| ------ | ---------------------------------------- | --------------------------------------------------------------------------------- |
| 400    | `VALIDATION_ERROR`, `BAD_REQUEST`        | Dados inválidos / JSON malformado                                                 |
| 401    | `SESSION_INVALID`, `INVALID_CREDENTIALS` | Sem sessão válida / login incorreto                                               |
| 403    | `FORBIDDEN`                              | Ação não permitida (inclui CSRF)                                                  |
| 404    | `NOT_FOUND`                              | Inexistente **ou de outro usuário**                                               |
| 409    | `CONFLICT` + códigos de domínio          | Duplicidade, estado incompatível                                                  |
| 413    | `PAYLOAD_TOO_LARGE`                      | Corpo acima do limite                                                             |
| 422    | códigos de domínio                       | Regra de negócio violada                                                          |
| 429    | `TOO_MANY_REQUESTS`                      | Rate limit (global `RATE_LIMIT`, 120/min; autenticação `AUTH_RATE_LIMIT`, 10/min) |
| 500    | `INTERNAL_ERROR`                         | Erro inesperado (detalhes só no log)                                              |
| 503    | `SERVICE_UNAVAILABLE`                    | Banco indisponível                                                                |

Mensagens são sempre em pt-BR e prontas para exibir. Cada resposta traz `x-request-id` para correlacionar com os logs.

## Paginação (padrão para listas)

Query `page` (≥1, padrão 1) e `pageSize` (1–100, padrão 20); resposta `{ items, page, pageSize, total }` (`Paginated<T>` em `@opelaris/shared`).

## Dinheiro e datas no contrato

- Valores: inteiros em centavos (`amountCents: 12345` = R$ 123,45).
- Datas financeiras: `"AAAA-MM-DD"`; instantes: ISO 8601 UTC.

## Endpoints

Pública = não exige access token. Limite estrito = `AUTH_RATE_LIMIT`.

| Método        | Rota                                                                                       | Descrição                                                                                                          | Acesso                      | Etapa  |
| ------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ | --------------------------- | ------ |
| GET           | `/health`                                                                                  | Disponibilidade da API e do banco                                                                                  | Pública                     | 2 ✅   |
| POST          | `/auth/register`                                                                           | Cadastro (nome, e-mail, telefone, senha, aceite) → sessão                                                          | Pública, limite estrito     | 4 ✅   |
| POST          | `/auth/login`                                                                              | Entrar (`rememberMe` opcional) → `{ accessToken, expiresIn, user }`                                                | Pública, limite estrito     | 4 ✅   |
| POST          | `/auth/refresh`                                                                            | Novo access token (gira o cookie)                                                                                  | Cookie + cabeçalho CSRF     | 4 ✅   |
| POST          | `/auth/logout`                                                                             | Encerra a sessão deste dispositivo (204)                                                                           | Cookie + cabeçalho CSRF     | 4 ✅   |
| POST          | `/auth/verify-email`                                                                       | Confirma o e-mail `{ token }` (204)                                                                                | Pública                     | 4 ✅   |
| POST          | `/auth/verify-email/resend`                                                                | Reenvia a confirmação (204)                                                                                        | Autenticada, limite estrito | 4 ✅   |
| POST          | `/auth/forgot-password`                                                                    | Envia link de recuperação; sempre 204                                                                              | Pública, limite estrito     | 4 ✅   |
| POST          | `/auth/reset-password`                                                                     | Nova senha `{ token, password }`; encerra todas as sessões (204)                                                   | Pública, limite estrito     | 4 ✅   |
| POST          | `/auth/confirm-email-change`                                                               | Confirma o novo e-mail `{ token }` (204)                                                                           | Pública                     | 4 ✅   |
| GET           | `/users/me`                                                                                | Perfil (`UserProfile`)                                                                                             | Autenticada                 | 4 ✅   |
| PATCH         | `/users/me`                                                                                | Atualiza nome e telefone                                                                                           | Autenticada                 | 4 ✅   |
| POST          | `/users/me/email-change`                                                                   | Pede troca de e-mail `{ newEmail, currentPassword }`                                                               | Autenticada                 | 4 ✅   |
| DELETE        | `/users/me/email-change`                                                                   | Cancela a troca pendente                                                                                           | Autenticada                 | 4 ✅   |
| POST          | `/users/me/password`                                                                       | Troca a senha; encerra as outras sessões (204)                                                                     | Autenticada                 | 4 ✅   |
| PUT           | `/users/me/avatar`                                                                         | Foto (multipart `file`, ≤ 5 MB, JPG/PNG/WebP)                                                                      | Autenticada                 | 4 ✅   |
| GET           | `/users/me/avatar`                                                                         | Foto em WebP 256×256                                                                                               | Autenticada                 | 4 ✅   |
| DELETE        | `/users/me/avatar`                                                                         | Remove a foto                                                                                                      | Autenticada                 | 4 ✅   |
| DELETE        | `/users/me`                                                                                | Exclui a conta `{ currentPassword, confirmation: "EXCLUIR" }` (204)                                                | Autenticada                 | 4 ✅   |
| GET           | `/sessions`                                                                                | Dispositivos conectados (`SessionInfo[]`, atual primeiro)                                                          | Autenticada                 | 4 ✅   |
| DELETE        | `/sessions/:id`                                                                            | Desconecta um dispositivo (de outro usuário → 404)                                                                 | Autenticada                 | 4 ✅   |
| DELETE        | `/sessions`                                                                                | Desconecta todos os outros dispositivos                                                                            | Autenticada                 | 4 ✅   |
| GET           | `/accounts`                                                                                | Contas com saldo calculado e total consolidado (`AccountList`)                                                     | Autenticada                 | 5 ✅   |
| POST          | `/accounts`                                                                                | Cria conta (saldo inicial pode ser negativo)                                                                       | Autenticada                 | 5 ✅   |
| GET           | `/accounts/:id`                                                                            | Conta                                                                                                              | Autenticada                 | 5 ✅   |
| PATCH         | `/accounts/:id`                                                                            | Edita dados (saldo inicial imutável; `version`)                                                                    | Autenticada                 | 5 ✅   |
| POST          | `/accounts/:id/archive` · `/unarchive`                                                     | Arquiva / reativa                                                                                                  | Autenticada                 | 5 ✅   |
| DELETE        | `/accounts/:id`                                                                            | Exclui conta sem movimentações (204)                                                                               | Autenticada                 | 5 ✅   |
| POST          | `/accounts/:id/adjustments`                                                                | Ajuste de saldo `{ amountCents, date, reason }`                                                                    | Autenticada                 | 5 ✅   |
| GET           | `/accounts/:id/statement`                                                                  | Extrato com saldo após cada linha (período, tipo, categoria, paginação)                                            | Autenticada                 | 5 ✅   |
| GET           | `/categories`                                                                              | Árvore de categorias (inclui arquivadas)                                                                           | Autenticada                 | 5 ✅   |
| POST          | `/categories`                                                                              | Cria categoria/subcategoria                                                                                        | Autenticada                 | 5 ✅   |
| GET · PUT     | `/categories/:id`                                                                          | Consulta / edita (`version`)                                                                                       | Autenticada                 | 5 ✅   |
| POST          | `/categories/:id/archive` · `/unarchive`                                                   | Arquiva (com subcategorias) / reativa                                                                              | Autenticada                 | 5 ✅   |
| POST          | `/categories/:id/delete`                                                                   | Exclui reclassificando `{ reassignToId }` (204)                                                                    | Autenticada                 | 5 ✅   |
| DELETE        | `/categories/:id`                                                                          | Exclui categoria sem lançamentos (204)                                                                             | Autenticada                 | 5 ✅   |
| GET           | `/transactions`                                                                            | Lista com filtros, pesquisa, ordenação e paginação                                                                 | Autenticada                 | 5 ✅   |
| POST          | `/transactions`                                                                            | Cria receita/despesa (`settledOn` = já pago por inteiro)                                                           | Autenticada                 | 5 ✅   |
| GET · PUT     | `/transactions/:id`                                                                        | Detalhe com pagamentos / edita com recálculo (Q-15)                                                                | Autenticada                 | 5 ✅   |
| POST          | `/transactions/:id/settlements`                                                            | Pagamento/recebimento total ou parcial                                                                             | Autenticada                 | 5 ✅   |
| POST          | `/transactions/:id/settlements/:sid/reverse`                                               | Estorna um pagamento (volta a pendente — Q-13)                                                                     | Autenticada                 | 5 ✅   |
| POST          | `/transactions/:id/cancel`                                                                 | Cancela e estorna todos os pagamentos                                                                              | Autenticada                 | 5 ✅   |
| DELETE        | `/transactions/:id`                                                                        | Exclui pendente sem pagamentos (204)                                                                               | Autenticada                 | 5 ✅   |
| GET           | `/transfers`                                                                               | Lista (período, conta, situação, paginação)                                                                        | Autenticada                 | 5 ✅   |
| POST          | `/transfers`                                                                               | Cria (até hoje = efetivada; futura = agendada), tarifa opcional                                                    | Autenticada                 | 5 ✅   |
| GET · PUT     | `/transfers/:id`                                                                           | Consulta / edita com recálculo dos dois saldos                                                                     | Autenticada                 | 5 ✅   |
| POST          | `/transfers/:id/confirm`                                                                   | Efetiva agendada `{ date }`                                                                                        | Autenticada                 | 5 ✅   |
| POST          | `/transfers/:id/reverse`                                                                   | Estorna efetivada (e a tarifa)                                                                                     | Autenticada                 | 5 ✅   |
| DELETE        | `/transfers/:id`                                                                           | Exclui agendada (204)                                                                                              | Autenticada                 | 5 ✅   |
| GET           | `/{accounts\|categories\|transactions\|transfers\|cards\|purchases\|invoices}/:id/history` | Histórico de alterações em pt-BR                                                                                   | Autenticada                 | 5–6 ✅ |
| GET           | `/cards`                                                                                   | Cartões com limite usado/disponível, fatura atual, faturas vencidas e totais dos ativos                            | Autenticada                 | 6 ✅   |
| POST          | `/cards`                                                                                   | Cria (sem número, CVV ou senha — RF071)                                                                            | Autenticada                 | 6 ✅   |
| GET · PUT     | `/cards/:id`                                                                               | Consulta / edita; mudar fechamento ou vencimento exige `cycleChange` = `current` \| `next` (Q-16)                  | Autenticada                 | 6 ✅   |
| POST          | `/cards/:id/archive · /unarchive`                                                          | Arquiva / reativa                                                                                                  | Autenticada                 | 6 ✅   |
| DELETE        | `/cards/:id`                                                                               | Exclui cartão sem compras nem faturas (204; senão `CARD_HAS_HISTORY`)                                              | Autenticada                 | 6 ✅   |
| GET           | `/cards/:id/invoices`                                                                      | Faturas anteriores, atual (mesmo sem itens, `id: null`) e futuras                                                  | Autenticada                 | 6 ✅   |
| GET           | `/cards/:id/schedule`                                                                      | Prévia `?date&installments&totalCents`: faturas de cada parcela, `suggestedPaidOutside` (Q-18) e limite disponível | Autenticada                 | 6 ✅   |
| GET           | `/purchases`                                                                               | Compras (cartão, período, categoria, situação, valor, texto, paginação)                                            | Autenticada                 | 6 ✅   |
| POST          | `/purchases`                                                                               | Cria à vista/parcelada; acima do limite responde `LIMIT_EXCEEDED` sem `confirmOverLimit: true`                     | Autenticada                 | 6 ✅   |
| GET · PUT     | `/purchases/:id`                                                                           | Detalhe com parcelas e créditos / edita (Q-17: com parcela faturada, só dados descritivos)                         | Autenticada                 | 6 ✅   |
| POST          | `/purchases/:id/refunds`                                                                   | Estorno parcial `{ amountCents }` como crédito na próxima fatura sem pagamento                                     | Autenticada                 | 6 ✅   |
| POST          | `/purchases/:id/cancel`                                                                    | Cancela: tira parcelas não faturadas e credita o já faturado                                                       | Autenticada                 | 6 ✅   |
| POST          | `/purchases/:id/anticipate`                                                                | Antecipa as últimas `count` parcelas para a fatura atual; `discountCents` opcional vira crédito                    | Autenticada                 | 6 ✅   |
| GET           | `/invoices/:id`                                                                            | Fatura com itens (parcelas, encargos, créditos) e pagamentos; totais calculados                                    | Autenticada                 | 6 ✅   |
| POST          | `/invoices/:id/payments`                                                                   | Paga `{ accountId, amountCents, paidOn }` (integral, parcial ou antecipado; nunca fatura futura)                   | Autenticada                 | 6 ✅   |
| POST          | `/invoices/:id/payments/:paymentId/reverse`                                                | Estorna o pagamento (devolve o saldo)                                                                              | Autenticada                 | 6 ✅   |
| POST · DELETE | `/invoices/:id/charges[/:itemId]`                                                          | Lança / remove encargo manual (RF080)                                                                              | Autenticada                 | 6 ✅   |

Códigos de domínio da Etapa 4: `EMAIL_IN_USE` (409), `SAME_EMAIL`, `WRONG_PASSWORD`, `INVALID_LINK`, `INVALID_IMAGE` (422).

Códigos de domínio da Etapa 5: `NOT_FOUND` (404, inclusive recurso de outro usuário ou id inválido), `VERSION_CONFLICT`, `NAME_IN_USE`, `ACCOUNT_HAS_MOVEMENTS`, `CATEGORY_IN_USE`, `CATEGORY_HAS_CHILDREN`, `INVALID_STATE` (409); `ACCOUNT_ARCHIVED`, `CATEGORY_ARCHIVED`, `CATEGORY_TYPE_MISMATCH`, `CATEGORY_SYSTEM`, `CATEGORY_LEVEL`, `CATEGORY_TYPE_LOCKED`, `REASSIGN_INVALID`, `DATE_IN_FUTURE`, `DATE_BEFORE_INITIAL_BALANCE`, `AMOUNT_EXCEEDS_REMAINING`, `AMOUNT_BELOW_SETTLED`, `FEE_MANAGED_BY_TRANSFER` (422). Todas as escritas financeiras rodam numa transação; o corpo de erro traz `details[].path` para o campo do formulário.

Códigos de domínio da Etapa 6: `CARD_HAS_HISTORY` (409); `CARD_ARCHIVED`, `CYCLE_CHANGE_REQUIRED`, `LIMIT_EXCEEDED` (com o disponível), `PURCHASE_LOCKED`, `ANTICIPATE_EXCEEDS`, `CHARGE_PAID`, `NOTHING_TO_PAY` (422). Reaproveitados: `NAME_IN_USE` e `INVALID_STATE` (fatura futura) (409); `DATE_IN_FUTURE` (compra futura), `AMOUNT_EXCEEDS_REMAINING` (estorno ou desconto acima do possível, pagamento acima do restante) e `NOT_FOUND` em 422 para conta padrão inválida.

Contratos planejados (doc §8.4): `/demo`, `/budgets`, `/dashboard`.
