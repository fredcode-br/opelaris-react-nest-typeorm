import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Etapa 7 — planejamento (LR011) e visão de fatos (plano §9, ADR-053).
 *
 * `finance_facts` concentra num só lugar a regra de reconhecimento usada em gastos por
 * categoria, limites e metas:
 * - realizado fora do cartão pela data do pagamento/recebimento (Q-2), sem pagamentos estornados;
 * - pendente pelo vencimento, só o restante a pagar/receber (previsão);
 * - cartão por item de fatura no mês do vencimento da fatura (RN021), créditos negativos;
 * - parcelas "pagas fora do Opelaris" não têm fatura e ficam de fora (Q-20);
 * - pagamento de fatura, transferências e ajustes não são fatos (RN001, RN005).
 */
export class Planning1797638400000 implements MigrationInterface {
  name = 'Planning1797638400000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE budgets (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        category_id uuid NOT NULL,
        kind varchar(16) NOT NULL,
        month date NOT NULL,
        amount_cents bigint NOT NULL,
        description varchar(255),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        version integer NOT NULL DEFAULT 1,
        CONSTRAINT budgets_id_workspace_unique UNIQUE (id, workspace_id),
        CONSTRAINT budgets_category_fk FOREIGN KEY (category_id, workspace_id)
          REFERENCES categories (id, workspace_id) ON DELETE CASCADE,
        CONSTRAINT budgets_kind_valid CHECK (kind IN ('expense_limit', 'income_goal')),
        CONSTRAINT budgets_month_first_day CHECK (EXTRACT(DAY FROM month) = 1),
        CONSTRAINT budgets_amount_positive CHECK (amount_cents > 0),
        CONSTRAINT budgets_unique UNIQUE (workspace_id, category_id, month, kind)
      )`);
    await queryRunner.query('CREATE INDEX budgets_month_idx ON budgets (workspace_id, month)');

    await queryRunner.query(`
      CREATE VIEW finance_facts AS
        SELECT s.id AS id, s.workspace_id, t.category_id, t.type, s.settled_on AS fact_date,
               s.amount_cents, 'realized'::varchar(8) AS status, 'settlement'::varchar(12) AS source,
               t.id AS transaction_id, NULL::uuid AS purchase_id, NULL::uuid AS invoice_id,
               t.description, s.account_id, NULL::uuid AS card_id, NULL::smallint AS installment_number
          FROM settlements s
          JOIN transactions t ON t.id = s.transaction_id
         WHERE s.reversed_at IS NULL
        UNION ALL
        SELECT t.id, t.workspace_id, t.category_id, t.type, t.due_date,
               t.amount_cents - paid.cents, 'forecast', 'pending',
               t.id, NULL, NULL, t.description, t.account_id, NULL, NULL
          FROM transactions t
          CROSS JOIN LATERAL (
            SELECT COALESCE(SUM(s.amount_cents), 0)::bigint AS cents
              FROM settlements s
             WHERE s.transaction_id = t.id AND s.reversed_at IS NULL
          ) paid
         WHERE t.status = 'pending' AND t.amount_cents > paid.cents
        UNION ALL
        SELECT i.id, i.workspace_id, i.category_id, 'expense', inv.due_date,
               i.amount_cents, 'realized', i.kind,
               NULL, i.purchase_id, i.invoice_id, i.description, NULL, i.card_id, i.installment_number
          FROM invoice_items i
          JOIN invoices inv ON inv.id = i.invoice_id`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP VIEW finance_facts');
    await queryRunner.query('DROP TABLE budgets');
  }
}
