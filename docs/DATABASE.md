# Banco de dados

PostgreSQL 19 + TypeORM 1.x. Modelo lógico completo aprovado: `ETAPA_1_PLANEJAMENTO.md` §9.

## Convenções

- PK `uuid` (`gen_random_uuid()`).
- Dinheiro: `bigint` em centavos, colunas `*_cents`, com transformer TypeORM que converte para `number` e rejeita valores fora de `Number.MAX_SAFE_INTEGER`.
- Datas financeiras: `date` (local, sem hora). Instantes: `timestamptz` (UTC).
- `workspace_id` em toda tabela de domínio; índices compostos começam por ele.
- `created_at`, `updated_at`; `version` (lock otimista) em entidades editáveis.
- Integridade no banco: FKs, `CHECK` (valores positivos, from ≠ to, dias 1–31), `UNIQUE` (ex.: `invoices(card_id, reference_month)`, `budgets(workspace_id, category_id, month, kind)`).
- Valores derivados (saldo, total de fatura, limite disponível, status de fatura) **não** são armazenados.
- Exclusão: arquivar por padrão; excluir só sem histórico; usuário excluído → remoção em cascata do workspace (LGPD).

## Migrations

- Ficam em `apps/api/src/database/migrations/` e são registradas na lista explícita `migrations/index.ts` (ESM, sem glob).
- Nome do arquivo: `<timestamp>-<descricao-kebab>.ts`; classe `<Descricao><timestamp>`.
- Toda migration tem `down` funcional — os testes de integração aplicam, revertem todas e reaplicam.
- Comandos (após `pnpm build`): `pnpm db:migrate`, `pnpm db:revert`, `pnpm --filter @opelaris/api db:migrations` (status).

| Migration                           | Conteúdo                                                                                                                                                                                                                                                                                    |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `1797206400000-initial-extensions`  | Extensões `citext` (e-mails) e `pg_trgm` (pesquisa em descrição/observações)                                                                                                                                                                                                                |
| `1797292800000-identity-and-access` | `users` (e-mail `citext` único, telefone E.164 com `CHECK`, hash Argon2id, consentimento), `workspaces` (moeda BRL), `memberships`, `sessions` (refresh em hash, família por dispositivo, expiração/rotação/revogação), `user_tokens` (tokens de e-mail em hash, uso único), `audit_events` |

## Identidade e acesso (Etapa 4)

- Cadastro cria usuário + workspace "Pessoal" + vínculo `owner` numa transação.
- Excluir o usuário apaga em cascata workspace, vínculos, sessões e tokens; `audit_events.actor_user_id` vira `NULL`.
- Não há colunas `theme` (preferência fica no dispositivo) nem `deleted_at` (exclusão é imediata — ADR-026).

## Núcleo financeiro (Etapa 5)

Migration `financial-core` (com `down` testado):

| Tabela            | Papel                                                                                                                                                                       |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `accounts`        | Contas; saldo inicial e data imutáveis; `archived_at`; nome único entre ativas (`lower(name)`)                                                                              |
| `categories`      | Receita/despesa, `parent_id` (um nível, mesmo tipo — trigger `categories_hierarchy`), `is_system` ("Outros", um por tipo), nome único por tipo e superior                   |
| `transactions`    | Receitas e despesas; status `pending/paid/received/canceled` coerente com o tipo (CHECK); `transfer_id` para tarifa; índices trigrama em descrição e observações; `version` |
| `settlements`     | Pagamentos/recebimentos (parciais), `reversed_at` quando estornados                                                                                                         |
| `transfers`       | Origem ≠ destino, `scheduled/completed/reversed`, `version`                                                                                                                 |
| `adjustments`     | Ajustes de saldo com motivo obrigatório                                                                                                                                     |
| `account_entries` | Ledger imutável (só INSERT; trigger bloqueia UPDATE); `kind` = settlement/transfer/adjustment com a origem correspondente; `reverses_entry_id` único                        |

- Saldo = `initial_balance_cents` + Σ `account_entries.amount_cents` (nunca armazenado).
- Valores em `bigint` (centavos); datas financeiras em `date`, lidas como texto `AAAA-MM-DD` (ADR-040).
- FKs compostas `(id, workspace_id)` em todas as referências (ADR-032). Excluir o workspace apaga tudo em cascata.
- `seed_default_categories(workspace)` cria as categorias padrão (Q-10); chamada no cadastro e, na migration, para ambientes existentes.
- `audit_events.created_at` e `account_entries.created_at` usam `clock_timestamp()` (ordem real dentro de uma transação — ADR-039).

## Bancos locais

`infra/postgres/init.sql` cria o usuário `opelaris` e os bancos `opelaris` e `opelaris_test`. Os testes de integração recusam qualquer banco cujo nome não termine em `_test`.

## Seeds

As categorias padrão são criadas pela função `seed_default_categories` (cadastro). Dados de demonstração ficam para a Etapa 8 (ambiente demonstrativo, gerado pelos próprios services de domínio); não há seed de dados financeiros de desenvolvimento, para não misturar dados fictícios com contas reais do PO.
