import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Receitas a receber de compras no cartão feitas por outra pessoa (Q-32): uma por responsável,
 * cartão e fatura. Se a fatura deixar de existir, a receita já recebida continua ligada ao cartão.
 */
export class CardReceivables1798416000000 implements MigrationInterface {
  name = 'CardReceivables1798416000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE transactions
        ADD COLUMN card_id uuid,
        ADD COLUMN invoice_id uuid,
        ADD CONSTRAINT transactions_card_fk FOREIGN KEY (card_id, workspace_id)
          REFERENCES credit_cards (id, workspace_id),
        ADD CONSTRAINT transactions_invoice_fk FOREIGN KEY (invoice_id, workspace_id)
          REFERENCES invoices (id, workspace_id) ON DELETE SET NULL (invoice_id),
        ADD CONSTRAINT transactions_receivable_check CHECK (
          (card_id IS NULL AND invoice_id IS NULL)
          OR (card_id IS NOT NULL AND type = 'income' AND transfer_id IS NULL)
        )
    `);
    await queryRunner.query(
      'CREATE INDEX transactions_card_idx ON transactions (card_id) WHERE card_id IS NOT NULL',
    );
    await queryRunner.query(
      'CREATE INDEX transactions_invoice_idx ON transactions (invoice_id) WHERE invoice_id IS NOT NULL',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE transactions DROP COLUMN invoice_id, DROP COLUMN card_id');
  }
}
