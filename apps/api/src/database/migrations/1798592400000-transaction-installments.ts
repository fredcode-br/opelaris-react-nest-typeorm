import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Receitas e despesas de conta parceladas (Q-35): o grupo liga as parcelas da mesma compra. */
export class TransactionInstallments1798592400000 implements MigrationInterface {
  name = 'TransactionInstallments1798592400000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE transactions
        ADD COLUMN installment_group_id uuid,
        ADD COLUMN installment_number smallint,
        ADD COLUMN installments_count smallint,
        ADD CONSTRAINT transactions_installment_complete
          CHECK (num_nonnulls(installment_group_id, installment_number, installments_count) IN (0, 3)),
        ADD CONSTRAINT transactions_installment_valid
          CHECK (installments_count BETWEEN 2 AND 120
                 AND installment_number BETWEEN 1 AND installments_count),
        ADD CONSTRAINT transactions_installment_unique
          UNIQUE (installment_group_id, installment_number)
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // Os lançamentos ficam; só perdem o número da parcela.
    await queryRunner.query(`
      ALTER TABLE transactions
        DROP CONSTRAINT transactions_installment_unique,
        DROP CONSTRAINT transactions_installment_valid,
        DROP CONSTRAINT transactions_installment_complete,
        DROP COLUMN installments_count,
        DROP COLUMN installment_number,
        DROP COLUMN installment_group_id
    `);
  }
}
