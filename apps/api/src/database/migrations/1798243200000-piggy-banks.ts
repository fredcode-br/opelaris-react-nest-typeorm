import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Cofrinhos (Q-30): dinheiro separado dentro de uma conta.
 *
 * Guardar e resgatar não passam por `account_entries`: o saldo da conta não muda, só a parte
 * dele que está livre. O guardado também nunca é armazenado: é Σ `piggy_bank_entries`, que só
 * recebe INSERT (UPDATE bloqueado por trigger, como no ledger).
 */
export class PiggyBanks1798243200000 implements MigrationInterface {
  name = 'PiggyBanks1798243200000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE piggy_banks (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        account_id uuid NOT NULL,
        name varchar(60) NOT NULL,
        target_cents bigint,
        color varchar(20) NOT NULL,
        icon varchar(40) NOT NULL,
        closed_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        version integer NOT NULL DEFAULT 1,
        CONSTRAINT piggy_banks_id_workspace_unique UNIQUE (id, workspace_id),
        CONSTRAINT piggy_banks_account_fk FOREIGN KEY (account_id, workspace_id)
          REFERENCES accounts (id, workspace_id) ON DELETE CASCADE,
        CONSTRAINT piggy_banks_target_positive CHECK (target_cents IS NULL OR target_cents > 0)
      )
    `);
    await queryRunner.query(
      'CREATE UNIQUE INDEX piggy_banks_name_unique ON piggy_banks (account_id, lower(name)) WHERE closed_at IS NULL',
    );
    await queryRunner.query('CREATE INDEX piggy_banks_workspace_idx ON piggy_banks (workspace_id)');

    // Sem cascata a partir do cofrinho: com movimentações, nem ele nem a conta podem ser apagados.
    await queryRunner.query(`
      CREATE TABLE piggy_bank_entries (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        piggy_bank_id uuid NOT NULL,
        amount_cents bigint NOT NULL,
        entry_date date NOT NULL,
        created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
        CONSTRAINT piggy_bank_entries_bank_fk FOREIGN KEY (piggy_bank_id, workspace_id)
          REFERENCES piggy_banks (id, workspace_id),
        CONSTRAINT piggy_bank_entries_amount_not_zero CHECK (amount_cents <> 0)
      )
    `);
    await queryRunner.query(
      'CREATE INDEX piggy_bank_entries_bank_idx ON piggy_bank_entries (piggy_bank_id, created_at)',
    );
    await queryRunner.query(`
      CREATE FUNCTION piggy_bank_entries_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'piggy_bank_entries is append-only: use an opposite entry'
          USING ERRCODE = 'restrict_violation';
      END
      $$
    `);
    await queryRunner.query(`
      CREATE TRIGGER piggy_bank_entries_no_update BEFORE UPDATE ON piggy_bank_entries
        FOR EACH ROW EXECUTE FUNCTION piggy_bank_entries_append_only()
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // O saldo das contas não depende dos cofrinhos: o dinheiro guardado volta a aparecer livre.
    await queryRunner.query('DROP TABLE piggy_bank_entries');
    await queryRunner.query('DROP FUNCTION piggy_bank_entries_append_only()');
    await queryRunner.query('DROP TABLE piggy_banks');
  }
}
