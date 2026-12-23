import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Compras recorrentes no cartão (LR010, Q-27).
 *
 * A série é `anchor_date` + `next_index`; `next_date` é a próxima cobrança já calculada, só para
 * a busca do que vence. A chave única (recorrência, ocorrência) impede duplicar (RN012, RN026).
 */
export class Recurrences1797811200000 implements MigrationInterface {
  name = 'Recurrences1797811200000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE recurrences (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        card_id uuid NOT NULL,
        category_id uuid NOT NULL,
        description varchar(120) NOT NULL,
        amount_cents bigint NOT NULL,
        frequency varchar(12) NOT NULL,
        start_date date NOT NULL,
        anchor_date date NOT NULL,
        next_index integer NOT NULL DEFAULT 0,
        next_date date,
        end_date date,
        max_occurrences smallint,
        launched_count integer NOT NULL DEFAULT 0,
        notes varchar(1000),
        status varchar(10) NOT NULL DEFAULT 'active',
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        version integer NOT NULL DEFAULT 1,
        CONSTRAINT recurrences_id_workspace_unique UNIQUE (id, workspace_id),
        CONSTRAINT recurrences_card_fk FOREIGN KEY (card_id, workspace_id)
          REFERENCES credit_cards (id, workspace_id),
        CONSTRAINT recurrences_category_fk FOREIGN KEY (category_id, workspace_id)
          REFERENCES categories (id, workspace_id),
        CONSTRAINT recurrences_amount_positive CHECK (amount_cents > 0),
        CONSTRAINT recurrences_frequency_valid CHECK (frequency IN
          ('daily', 'weekly', 'biweekly', 'monthly', 'bimonthly', 'quarterly', 'semiannual', 'annual')),
        CONSTRAINT recurrences_status_valid CHECK (status IN ('active', 'paused', 'ended')),
        CONSTRAINT recurrences_single_end CHECK (end_date IS NULL OR max_occurrences IS NULL),
        CONSTRAINT recurrences_counters_valid CHECK (next_index >= 0 AND launched_count >= 0
          AND (max_occurrences IS NULL OR max_occurrences BETWEEN 1 AND 999)),
        CONSTRAINT recurrences_active_has_next CHECK (status <> 'active' OR next_date IS NOT NULL)
      )
    `);
    await queryRunner.query('CREATE INDEX recurrences_card_idx ON recurrences (card_id)');
    await queryRunner.query('CREATE INDEX recurrences_category_idx ON recurrences (category_id)');
    await queryRunner.query(
      "CREATE INDEX recurrences_due_idx ON recurrences (workspace_id, next_date) WHERE status = 'active'",
    );
    await queryRunner.query(`
      ALTER TABLE purchases
        ADD COLUMN recurrence_id uuid,
        ADD COLUMN occurrence_date date,
        ADD CONSTRAINT purchases_recurrence_fk FOREIGN KEY (recurrence_id, workspace_id)
          REFERENCES recurrences (id, workspace_id),
        ADD CONSTRAINT purchases_occurrence_complete
          CHECK ((recurrence_id IS NULL) = (occurrence_date IS NULL)),
        ADD CONSTRAINT purchases_occurrence_unique UNIQUE (recurrence_id, occurrence_date)
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // As compras já lançadas ficam; só perdem o vínculo com a recorrência.
    await queryRunner.query(`
      ALTER TABLE purchases
        DROP CONSTRAINT purchases_occurrence_unique,
        DROP CONSTRAINT purchases_occurrence_complete,
        DROP CONSTRAINT purchases_recurrence_fk,
        DROP COLUMN occurrence_date,
        DROP COLUMN recurrence_id
    `);
    await queryRunner.query('DROP TABLE recurrences');
  }
}
