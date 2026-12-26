import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Receitas e despesas recorrentes em contas (Q-33): a recorrência passa a ter um cartão ou uma
 * conta. A chave única (recorrência, ocorrência) impede lançar duas vezes (RN012, RN026).
 */
export class AccountRecurrences1798502400000 implements MigrationInterface {
  name = 'AccountRecurrences1798502400000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE recurrences
        ALTER COLUMN card_id DROP NOT NULL,
        ADD COLUMN account_id uuid,
        ADD COLUMN type varchar(10) NOT NULL DEFAULT 'expense',
        ADD CONSTRAINT recurrences_account_fk FOREIGN KEY (account_id, workspace_id)
          REFERENCES accounts (id, workspace_id),
        ADD CONSTRAINT recurrences_type_valid CHECK (type IN ('income', 'expense')),
        ADD CONSTRAINT recurrences_single_target CHECK (
          (card_id IS NULL) <> (account_id IS NULL) AND (card_id IS NULL OR type = 'expense')
        )
    `);
    await queryRunner.query(
      'CREATE INDEX recurrences_account_idx ON recurrences (account_id) WHERE account_id IS NOT NULL',
    );
    await queryRunner.query(`
      ALTER TABLE transactions
        ADD COLUMN recurrence_id uuid,
        ADD COLUMN occurrence_date date,
        ADD CONSTRAINT transactions_recurrence_fk FOREIGN KEY (recurrence_id, workspace_id)
          REFERENCES recurrences (id, workspace_id),
        ADD CONSTRAINT transactions_occurrence_complete
          CHECK ((recurrence_id IS NULL) = (occurrence_date IS NULL)),
        ADD CONSTRAINT transactions_occurrence_unique UNIQUE (recurrence_id, occurrence_date)
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // Os lançamentos já criados ficam; só perdem o vínculo com a recorrência.
    await queryRunner.query(`
      ALTER TABLE transactions
        DROP CONSTRAINT transactions_occurrence_unique,
        DROP CONSTRAINT transactions_occurrence_complete,
        DROP CONSTRAINT transactions_recurrence_fk,
        DROP COLUMN occurrence_date,
        DROP COLUMN recurrence_id
    `);
    await queryRunner.query('DELETE FROM recurrences WHERE card_id IS NULL');
    await queryRunner.query(`
      ALTER TABLE recurrences
        DROP CONSTRAINT recurrences_single_target,
        DROP CONSTRAINT recurrences_type_valid,
        DROP COLUMN type,
        DROP COLUMN account_id,
        ALTER COLUMN card_id SET NOT NULL
    `);
  }
}
