import type { MigrationInterface, QueryRunner } from 'typeorm';

const ATTRIBUTABLE = ['transactions', 'purchases', 'recurrences'] as const;

/**
 * Pessoas e lembretes pelo WhatsApp (Q-31).
 *
 * Excluir a pessoa apaga o telefone e os lembretes dela; as movimentações ficam, sem a pessoa.
 * A chave única em `whatsapp_reminder_items` impede cobrar duas vezes o mesmo vencimento.
 */
export class People1798329600000 implements MigrationInterface {
  name = 'People1798329600000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE people (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        name varchar(80) NOT NULL,
        phone varchar(16) NOT NULL,
        reminders_enabled boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        version integer NOT NULL DEFAULT 1,
        CONSTRAINT people_id_workspace_unique UNIQUE (id, workspace_id)
      )
    `);
    await queryRunner.query(
      'CREATE UNIQUE INDEX people_name_unique ON people (workspace_id, lower(name))',
    );
    for (const table of ATTRIBUTABLE) {
      await queryRunner.query(`
        ALTER TABLE ${table}
          ADD COLUMN person_id uuid,
          ADD CONSTRAINT ${table}_person_fk FOREIGN KEY (person_id, workspace_id)
            REFERENCES people (id, workspace_id) ON DELETE SET NULL (person_id)
      `);
      await queryRunner.query(
        `CREATE INDEX ${table}_person_idx ON ${table} (person_id) WHERE person_id IS NOT NULL`,
      );
    }
    await queryRunner.query(`
      CREATE TABLE whatsapp_reminders (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        person_id uuid NOT NULL,
        due_date date NOT NULL,
        amount_cents bigint NOT NULL,
        status varchar(12) NOT NULL DEFAULT 'unconfirmed',
        created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
        CONSTRAINT whatsapp_reminders_person_fk FOREIGN KEY (person_id, workspace_id)
          REFERENCES people (id, workspace_id) ON DELETE CASCADE,
        CONSTRAINT whatsapp_reminders_status_check
          CHECK (status IN ('sent', 'failed', 'unconfirmed')),
        CONSTRAINT whatsapp_reminders_amount_positive CHECK (amount_cents > 0)
      )
    `);
    await queryRunner.query(
      'CREATE INDEX whatsapp_reminders_person_idx ON whatsapp_reminders (person_id, created_at)',
    );
    await queryRunner.query(`
      CREATE TABLE whatsapp_reminder_items (
        person_id uuid NOT NULL REFERENCES people (id) ON DELETE CASCADE,
        item_key varchar(120) NOT NULL,
        reminder_id uuid NOT NULL REFERENCES whatsapp_reminders (id) ON DELETE CASCADE,
        PRIMARY KEY (person_id, item_key)
      )
    `);
    await queryRunner.query(
      'CREATE INDEX whatsapp_reminder_items_reminder_idx ON whatsapp_reminder_items (reminder_id)',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE whatsapp_reminder_items');
    await queryRunner.query('DROP TABLE whatsapp_reminders');
    for (const table of ATTRIBUTABLE) {
      await queryRunner.query(`ALTER TABLE ${table} DROP COLUMN person_id`);
    }
    await queryRunner.query('DROP TABLE people');
  }
}
