# Banco de dados

PostgreSQL 19 + TypeORM 1.x. Modelo lógico completo aprovado: `ETAPA_1_PLANEJAMENTO.md` §9.

## Convenções

- PK `uuid` (`gen_random_uuid()`).
- Dinheiro: `bigint` em centavos, colunas `*_cents`, com transformer TypeORM que converte para `number` e rejeita valores fora de `Number.MAX_SAFE_INTEGER`.
- Datas financeiras: `date` (local, sem hora). Instantes: `timestamptz` (UTC).
- `workspace_id` em toda tabela de domínio; índices compostos começam por ele.
- `created_at`, `updated_at`; `version` (lock otimista) em entidades editáveis.
- Integridade no banco: FKs, `CHECK` (valores positivos, from ≠ to, dias 1–31), `UNIQUE` (ex.: `invoices(card_id, closing_date)` adiável — ADR-044, `budgets(workspace_id, category_id, month, kind)`).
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
- `seed_default_categories(workspace)` cria as categorias padrão que faltam, a partir de `default_categories()` (lista da Q-40); chamada no cadastro e, na migration, para ambientes existentes.
- Migration `default-categories` (Q-40): converte as categorias padrão antigas nas equivalentes, no mesmo registro. O `down` mantém as categorias e só troca os ícones que a versão anterior não conhece — ADR-074.
- Migration `vehicles-and-transport` (Q-41): junta "Transporte" e "Veículos" e soma os limites do mesmo mês. O `down` não separa de novo — ADR-075.
- Migration `essential-and-optional-plans` (Q-42): acrescenta as duas categorias de planos, sem recriar as demais — ADR-076.
- Migration `final-categories` (Q-43): lista final; renomeia, move ou junta as categorias que saem, com tudo o que usa cada uma — ADR-077.
- `audit_events.created_at` e `account_entries.created_at` usam `clock_timestamp()` (ordem real dentro de uma transação — ADR-039).

## Cartões, faturas e parcelas (Etapa 6)

Migration `credit-cards` (com `down` testado):

| Tabela             | Papel                                                                                                                                                                                                                              |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `credit_cards`     | Nome, instituição, bandeira (CHECK), limite > 0, dias de fechamento/vencimento 1–31, conta padrão opcional (`ON DELETE SET NULL`), cor, ícone, `archived_at`, `version`; nome único entre ativos. Sem número, CVV ou senha (RF071) |
| `card_cycles`      | Segmentos do ciclo com `applies_after` (`NULL` = desde o início), único por cartão — ADR-043                                                                                                                                       |
| `invoices`         | Criada sob demanda; `closing_date` < `due_date`; único (cartão, fechamento) `DEFERRABLE INITIALLY DEFERRED` — ADR-044                                                                                                              |
| `purchases`        | Total, data, parcelas (1–48), `paid_outside_count` (Q-18), situação `active/canceled`, `version`; índice trigrama na descrição                                                                                                     |
| `invoice_items`    | `installment` (com número; `invoice_id` nulo = paga fora), `charge`, `credit` (valor negativo) e `adjustment` (Q-36, qualquer sinal); parcela única por compra e número; `anticipated`                                             |
| `invoice_payments` | Pagamentos de fatura (conta, valor, data, `reversed_at`)                                                                                                                                                                           |

- `account_entries` ganhou `invoice_payment_id` e o `kind` `invoice_payment`; o CHECK passou a exigir exatamente uma origem (`num_nonnulls(...) = 1`).
- Compras nunca tocam o ledger; só o pagamento da fatura muda saldo (RF068, RF079).
- Total, pago, restante, situação, "vencida" e limite são calculados por consulta (ADR-046).

### Compras recorrentes (Q-27)

Migration `recurrences` (com `down` testado):

- `recurrences`: cartão, categoria, valor, frequência, início, âncora e índice da série, próxima data, término (data ou quantidade), total lançado, situação e `version`.
- `purchases` ganhou `recurrence_id` e `occurrence_date`, únicos em conjunto: a mesma cobrança nunca é lançada duas vezes (RN012, RN026) — ADR-063.
- Migration `account-recurrences` (Q-33): `recurrences` ganhou `type` e `account_id`; `card_id` ficou opcional e uma restrição exige exatamente um dos dois (cartão só com despesa). `transactions` ganhou `recurrence_id` e `occurrence_date`, com a mesma chave única. O `down` apaga as recorrências de conta e preserva os lançamentos — ADR-069.
- Migration `recurrence-horizon` (Q-34): `months_ahead` (1 a 60, padrão 12); recorrência de conta pode seguir ativa sem próxima data quando tudo já foi lançado — ADR-070.
- Migration `transaction-installments` (Q-35): `transactions` ganhou `installment_group_id`, `installment_number` e `installments_count` (todos ou nenhum; de 2 a 120), com número único no grupo. O `down` preserva os lançamentos — ADR-071.

## Cofrinhos (Q-30)

Migration `piggy-banks` (com `down` testado):

- `piggy_banks`: conta (FK composta com o espaço), nome único entre os abertos da conta, objetivo opcional > 0, cor, ícone, `closed_at` e `version`.
- `piggy_bank_entries`: valor guardado (positivo) ou resgatado (negativo) e data; só recebe INSERT (trigger). O guardado é sempre a soma — ADR-066.
- Nada disso toca `account_entries`: o saldo da conta não muda.

## Pessoas e lembretes (Q-31)

Migration `people` (com `down` testado):

- `people`: nome (único no espaço), telefone em E.164, `reminders_enabled` e `version`.
- `transactions`, `purchases` e `recurrences` ganharam `person_id` (FK composta com o espaço, `ON DELETE SET NULL` só nessa coluna).
- `whatsapp_reminders`: pessoa, vencimento, valor e situação (`sent`, `failed`, `unconfirmed`). Apagados com a pessoa.
- `whatsapp_reminder_items`: chave única por pessoa e cobrança; impede lembrar duas vezes — ADR-067.

Migration `card-receivables` (Q-32, com `down` testado): `transactions` ganha `card_id` e `invoice_id`, preenchidos só nas receitas a receber geradas por compras no cartão. Uma por pessoa e fatura, garantido pela trava do cartão — ADR-068.

## Planejamento (Etapa 7)

Migration `planning` (com `down` testado):

| Objeto    | Papel                                                                                                                                                                                                                                   |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `budgets` | Limite de despesa ou meta de receita: categoria (FK composta com o espaço, `ON DELETE CASCADE`), `kind` (`expense_limit`/`income_goal`), `month` (1º dia, CHECK), valor > 0, descrição, `version`; único (espaço, categoria, mês, tipo) |

Migration `demo` (com `down` testado, que apaga as demonstrações antes de remover as colunas): `users.is_demo` e `users.demo_expires_at` (CHECK: só demonstração tem prazo), índice parcial em `demo_expires_at`. Excluir o usuário apaga o espaço, as sessões e os dados em cascata.
| `finance_facts` | Visão: pagamentos não estornados (realizado), saldo pendente (previsto) e itens de fatura com fatura (realizado no vencimento da fatura; créditos negativos) — ADR-053 |

- Indicadores de limites e metas são calculados a cada leitura (ADR-054); nada é guardado além do valor planejado.

## Bancos locais

`infra/postgres/init.sql` cria o usuário `opelaris` e os bancos `opelaris` e `opelaris_test`. Os testes de integração recusam qualquer banco cujo nome não termine em `_test`.

## Seeds

As categorias padrão são criadas pela função `seed_default_categories` (cadastro). Dados de demonstração ficam para a Etapa 8 (ambiente demonstrativo, gerado pelos próprios services de domínio); não há seed de dados financeiros de desenvolvimento, para não misturar dados fictícios com contas reais do PO.
