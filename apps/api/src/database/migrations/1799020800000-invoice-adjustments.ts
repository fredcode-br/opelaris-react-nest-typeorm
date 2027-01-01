import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Ajuste manual do valor da fatura (Q-36) e correção dos estornos que sobraram em compras já
 * canceladas (Q-38): o cancelamento mantinha o crédito mesmo tirando as parcelas que ele abatia.
 */
export class InvoiceAdjustments1799020800000 implements MigrationInterface {
  name = 'InvoiceAdjustments1799020800000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE invoice_items
        DROP CONSTRAINT invoice_items_kind_valid,
        ADD CONSTRAINT invoice_items_kind_valid CHECK (
          (kind = 'installment' AND purchase_id IS NOT NULL AND installment_number >= 1 AND amount_cents > 0)
          OR (kind = 'charge' AND purchase_id IS NULL AND installment_number IS NULL
              AND invoice_id IS NOT NULL AND amount_cents > 0)
          OR (kind = 'credit' AND installment_number IS NULL AND invoice_id IS NOT NULL AND amount_cents < 0)
          OR (kind = 'adjustment' AND purchase_id IS NULL AND installment_number IS NULL
              AND invoice_id IS NOT NULL AND amount_cents <> 0)
        )
    `);

    // Só o crédito que passa do que a compra ainda tem nas faturas, e só em fatura que não
    // fechou nem recebeu pagamento. Compras com parcelas pagas fora ficam como estão: nelas o
    // crédito pode ser uma devolução real. Do mais novo ao mais antigo; fica no histórico da compra.
    await queryRunner.query(`
      CREATE TEMPORARY TABLE leftover_credits ON COMMIT DROP AS
      WITH excess AS (
        SELECT p.id AS purchase_id, -SUM(it.amount_cents) AS cents
          FROM purchases p
          JOIN invoice_items it ON it.purchase_id = p.id AND it.invoice_id IS NOT NULL
         WHERE p.status = 'canceled' AND p.paid_outside_count = 0
         GROUP BY p.id
        HAVING SUM(it.amount_cents) < 0
      ), candidates AS (
        SELECT it.id, it.workspace_id, it.purchase_id, it.invoice_id, -it.amount_cents AS cents,
               e.cents - COALESCE(SUM(-it.amount_cents) OVER (
                 PARTITION BY it.purchase_id ORDER BY it.created_at DESC, it.id
                 ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0) AS still_over
          FROM invoice_items it
          JOIN excess e ON e.purchase_id = it.purchase_id
          JOIN invoices i ON i.id = it.invoice_id
         WHERE it.kind = 'credit'
           AND i.closing_date > (now() AT TIME ZONE 'America/Sao_Paulo')::date
           AND NOT EXISTS (SELECT 1 FROM invoice_payments ip
                            WHERE ip.invoice_id = i.id AND ip.reversed_at IS NULL)
      )
      SELECT id, workspace_id, purchase_id, invoice_id, cents, LEAST(cents, still_over) AS removed
        FROM candidates WHERE still_over > 0
    `);
    await queryRunner.query(`
      INSERT INTO audit_events (workspace_id, entity_type, entity_id, action, changes)
      SELECT workspace_id, 'purchase', purchase_id, 'leftover_credit_removed',
             jsonb_build_object('amountCents', SUM(removed)::bigint)
        FROM leftover_credits GROUP BY workspace_id, purchase_id
    `);
    await queryRunner.query(`
      UPDATE invoice_items it SET amount_cents = it.amount_cents + l.removed
        FROM leftover_credits l WHERE l.id = it.id AND l.removed < l.cents
    `);
    await queryRunner.query(`
      DELETE FROM invoice_items it USING leftover_credits l
       WHERE l.id = it.id AND l.removed = l.cents
    `);
    await queryRunner.query(`
      DELETE FROM invoices i
       WHERE i.id IN (SELECT invoice_id FROM leftover_credits)
         AND NOT EXISTS (SELECT 1 FROM invoice_items it WHERE it.invoice_id = i.id)
         AND NOT EXISTS (SELECT 1 FROM invoice_payments ip WHERE ip.invoice_id = i.id)
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // Os créditos corrigidos não voltam: eram um erro do cancelamento.
    await queryRunner.query("DELETE FROM invoice_items WHERE kind = 'adjustment'");
    await queryRunner.query(`
      ALTER TABLE invoice_items
        DROP CONSTRAINT invoice_items_kind_valid,
        ADD CONSTRAINT invoice_items_kind_valid CHECK (
          (kind = 'installment' AND purchase_id IS NOT NULL AND installment_number >= 1 AND amount_cents > 0)
          OR (kind = 'charge' AND purchase_id IS NULL AND installment_number IS NULL
              AND invoice_id IS NOT NULL AND amount_cents > 0)
          OR (kind = 'credit' AND installment_number IS NULL AND invoice_id IS NOT NULL AND amount_cents < 0)
        )
    `);
  }
}
