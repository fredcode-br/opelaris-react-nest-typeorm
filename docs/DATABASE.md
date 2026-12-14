# Banco de dados

PostgreSQL 17 + TypeORM 1.x. Modelo lógico completo aprovado: `ETAPA_1_PLANEJAMENTO.md` §9.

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

| Migration                          | Conteúdo                                                                     |
| ---------------------------------- | ---------------------------------------------------------------------------- |
| `1797206400000-initial-extensions` | Extensões `citext` (e-mails) e `pg_trgm` (pesquisa em descrição/observações) |

## Bancos locais

`infra/postgres/init.sql` cria o usuário `opelaris` e os bancos `opelaris` e `opelaris_test`. Os testes de integração recusam qualquer banco cujo nome não termine em `_test`.

## Seeds

Previstos para a Etapa 5 (dados de desenvolvimento) e Etapa 8 (ambiente demonstrativo, gerado pelos próprios services de domínio).
