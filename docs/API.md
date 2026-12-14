# API

- Base: `/api/v1` · Documentação interativa: `/api/docs` (JSON em `/api/docs-json`), ligada por padrão fora de produção (`SWAGGER_ENABLED`).
- Formato: JSON. Corpo máximo: 100 KB.
- Autenticação (Etapa 4): `Authorization: Bearer <access token>`; refresh por cookie HttpOnly restrito a `/api/v1/auth`.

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

| Status | Código                            | Quando                               |
| ------ | --------------------------------- | ------------------------------------ |
| 400    | `VALIDATION_ERROR`, `BAD_REQUEST` | Dados inválidos / JSON malformado    |
| 401    | `UNAUTHORIZED`                    | Sem sessão válida                    |
| 403    | `FORBIDDEN`                       | Ação não permitida                   |
| 404    | `NOT_FOUND`                       | Inexistente **ou de outro usuário**  |
| 409    | `CONFLICT` + códigos de domínio   | Duplicidade, estado incompatível     |
| 413    | `PAYLOAD_TOO_LARGE`               | Corpo acima do limite                |
| 422    | códigos de domínio                | Regra de negócio violada             |
| 429    | `TOO_MANY_REQUESTS`               | Rate limit (global: 120/min por IP)  |
| 500    | `INTERNAL_ERROR`                  | Erro inesperado (detalhes só no log) |
| 503    | `SERVICE_UNAVAILABLE`             | Banco indisponível                   |

Mensagens são sempre em pt-BR e prontas para exibir. Cada resposta traz `x-request-id` para correlacionar com os logs.

## Paginação (padrão para listas)

Query `page` (≥1, padrão 1) e `pageSize` (1–100, padrão 20); resposta `{ items, page, pageSize, total }` (`Paginated<T>` em `@opelaris/shared`).

## Dinheiro e datas no contrato

- Valores: inteiros em centavos (`amountCents: 12345` = R$ 123,45).
- Datas financeiras: `"AAAA-MM-DD"`; instantes: ISO 8601 UTC.

## Endpoints

| Método | Rota      | Descrição                         | Etapa |
| ------ | --------- | --------------------------------- | ----- |
| GET    | `/health` | Disponibilidade da API e do banco | 2 ✅  |

Contratos planejados (doc §8.4): `/auth/*`, `/me`, `/demo`, `/accounts`, `/categories`, `/transactions`, `/transfers`, `/cards`, `/purchases`, `/invoices`, `/budgets`, `/dashboard`.
