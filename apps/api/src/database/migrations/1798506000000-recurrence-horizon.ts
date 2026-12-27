import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Meses lançados à frente nas recorrências de conta (Q-34): 12 por padrão, ajustável. Com todas as datas já lançadas, a
 * recorrência segue ativa, sem próxima data, até a última passar.
 */
export class RecurrenceHorizon1798506000000 implements MigrationInterface {
  name = 'RecurrenceHorizon1798506000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE recurrences
        ADD COLUMN months_ahead smallint NOT NULL DEFAULT 12,
        ADD CONSTRAINT recurrences_months_ahead_valid CHECK (months_ahead BETWEEN 1 AND 60),
        DROP CONSTRAINT recurrences_active_has_next,
        ADD CONSTRAINT recurrences_active_has_next
          CHECK (status <> 'active' OR next_date IS NOT NULL OR account_id IS NOT NULL)
    `);
    // Antes, a última data lançada à frente já encerrava a recorrência sozinha: volta a ficar ativa.
    await queryRunner.query(`
      UPDATE recurrences r SET status = 'active', updated_at = now(), version = version + 1
       WHERE r.account_id IS NOT NULL AND r.status = 'ended'
         AND EXISTS (SELECT 1 FROM audit_events e
                      WHERE e.workspace_id = r.workspace_id AND e.entity_type = 'recurrence'
                        AND e.entity_id = r.id AND e.action = 'completed')
         AND EXISTS (SELECT 1 FROM transactions t
                      WHERE t.recurrence_id = r.id
                        AND t.occurrence_date > (now() AT TIME ZONE 'America/Sao_Paulo')::date)
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      "UPDATE recurrences SET status = 'ended' WHERE status = 'active' AND next_date IS NULL",
    );
    await queryRunner.query(`
      ALTER TABLE recurrences
        DROP CONSTRAINT recurrences_active_has_next,
        ADD CONSTRAINT recurrences_active_has_next
          CHECK (status <> 'active' OR next_date IS NOT NULL),
        DROP COLUMN months_ahead
    `);
  }
}
