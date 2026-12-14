import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Núcleo financeiro (plano §9.2): contas, categorias, receitas/despesas com liquidações,
 * transferências, ajustes e o ledger imutável `account_entries`.
 *
 * - Saldo nunca é armazenado: saldo inicial + Σ account_entries (ADR-008).
 * - O ledger só recebe INSERT; correções e estornos são lançamentos compensatórios
 *   (`reverses_entry_id`). UPDATE é bloqueado por trigger.
 * - FKs compostas (id, workspace_id) impedem que um registro aponte para dados de
 *   outro ambiente, mesmo que a aplicação erre (defesa em profundidade, RNF002).
 * - Categorias padrão (Q-10) vêm da função `seed_default_categories`, chamada no cadastro
 *   e aqui para os ambientes que já existiam.
 */
export class FinancialCore1797379200000 implements MigrationInterface {
  name = 'FinancialCore1797379200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Histórico: eventos da mesma operação (ex.: criar e pagar) precisam de ordem distinta.
    await queryRunner.query(
      'ALTER TABLE audit_events ALTER COLUMN created_at SET DEFAULT clock_timestamp()',
    );
    await queryRunner.query(`
      CREATE TABLE accounts (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        name varchar(60) NOT NULL,
        type varchar(20) NOT NULL,
        institution varchar(80),
        initial_balance_cents bigint NOT NULL,
        initial_balance_date date NOT NULL,
        color varchar(20) NOT NULL,
        icon varchar(40) NOT NULL,
        description varchar(255),
        archived_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        version integer NOT NULL DEFAULT 1,
        CONSTRAINT accounts_id_workspace_unique UNIQUE (id, workspace_id),
        CONSTRAINT accounts_type_valid
          CHECK (type IN ('checking', 'savings', 'wallet', 'payment', 'investment', 'other'))
      )
    `);
    await queryRunner.query(
      'CREATE UNIQUE INDEX accounts_name_unique ON accounts (workspace_id, lower(name)) WHERE archived_at IS NULL',
    );

    await queryRunner.query(`
      CREATE TABLE categories (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        parent_id uuid,
        type varchar(10) NOT NULL,
        name varchar(60) NOT NULL,
        color varchar(20) NOT NULL,
        icon varchar(40) NOT NULL,
        description varchar(255),
        is_system boolean NOT NULL DEFAULT false,
        archived_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        version integer NOT NULL DEFAULT 1,
        CONSTRAINT categories_id_workspace_unique UNIQUE (id, workspace_id),
        CONSTRAINT categories_type_valid CHECK (type IN ('income', 'expense')),
        CONSTRAINT categories_parent_fk FOREIGN KEY (parent_id, workspace_id)
          REFERENCES categories (id, workspace_id),
        CONSTRAINT categories_not_own_parent CHECK (parent_id IS NULL OR parent_id <> id),
        CONSTRAINT categories_system_top_level CHECK (NOT is_system OR parent_id IS NULL)
      )
    `);
    // RF026: nome único no mesmo tipo e na mesma categoria superior (sem diferenciar maiúsculas).
    await queryRunner.query(`
      CREATE UNIQUE INDEX categories_name_unique ON categories
        (workspace_id, type, COALESCE(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name))
    `);
    await queryRunner.query(
      'CREATE UNIQUE INDEX categories_system_unique ON categories (workspace_id, type) WHERE is_system',
    );
    await queryRunner.query('CREATE INDEX categories_parent_idx ON categories (parent_id)');

    // RF023: um único nível de subcategorias, do mesmo tipo da superior.
    await queryRunner.query(`
      CREATE FUNCTION categories_check_hierarchy() RETURNS trigger LANGUAGE plpgsql AS $$
      DECLARE
        parent_row categories%ROWTYPE;
      BEGIN
        IF NEW.parent_id IS NOT NULL THEN
          SELECT * INTO parent_row FROM categories WHERE id = NEW.parent_id;
          IF parent_row.parent_id IS NOT NULL
             OR EXISTS (SELECT 1 FROM categories WHERE parent_id = NEW.id) THEN
            RAISE EXCEPTION 'categories allow a single level of subcategories'
              USING ERRCODE = 'check_violation', CONSTRAINT = 'categories_one_level';
          END IF;
          IF parent_row.type <> NEW.type THEN
            RAISE EXCEPTION 'subcategory type must match its parent'
              USING ERRCODE = 'check_violation', CONSTRAINT = 'categories_parent_type';
          END IF;
        ELSIF EXISTS (SELECT 1 FROM categories WHERE parent_id = NEW.id AND type <> NEW.type) THEN
          RAISE EXCEPTION 'subcategory type must match its parent'
            USING ERRCODE = 'check_violation', CONSTRAINT = 'categories_parent_type';
        END IF;
        RETURN NEW;
      END
      $$
    `);
    await queryRunner.query(`
      CREATE TRIGGER categories_hierarchy BEFORE INSERT OR UPDATE OF parent_id, type ON categories
        FOR EACH ROW EXECUTE FUNCTION categories_check_hierarchy()
    `);

    await queryRunner.query(`
      CREATE TABLE transfers (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        from_account_id uuid NOT NULL,
        to_account_id uuid NOT NULL,
        amount_cents bigint NOT NULL,
        date date NOT NULL,
        description varchar(120) NOT NULL,
        notes varchar(1000),
        status varchar(12) NOT NULL,
        reversed_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        version integer NOT NULL DEFAULT 1,
        CONSTRAINT transfers_id_workspace_unique UNIQUE (id, workspace_id),
        CONSTRAINT transfers_from_fk FOREIGN KEY (from_account_id, workspace_id)
          REFERENCES accounts (id, workspace_id),
        CONSTRAINT transfers_to_fk FOREIGN KEY (to_account_id, workspace_id)
          REFERENCES accounts (id, workspace_id),
        CONSTRAINT transfers_distinct_accounts CHECK (from_account_id <> to_account_id),
        CONSTRAINT transfers_amount_positive CHECK (amount_cents > 0),
        CONSTRAINT transfers_status_valid CHECK (status IN ('scheduled', 'completed', 'reversed'))
      )
    `);
    await queryRunner.query('CREATE INDEX transfers_date_idx ON transfers (workspace_id, date)');
    await queryRunner.query('CREATE INDEX transfers_from_idx ON transfers (from_account_id)');
    await queryRunner.query('CREATE INDEX transfers_to_idx ON transfers (to_account_id)');

    await queryRunner.query(`
      CREATE TABLE transactions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        type varchar(10) NOT NULL,
        description varchar(120) NOT NULL,
        amount_cents bigint NOT NULL,
        category_id uuid NOT NULL,
        account_id uuid NOT NULL,
        date date NOT NULL,
        due_date date NOT NULL,
        status varchar(10) NOT NULL,
        notes varchar(1000),
        transfer_id uuid,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        version integer NOT NULL DEFAULT 1,
        CONSTRAINT transactions_id_workspace_unique UNIQUE (id, workspace_id),
        CONSTRAINT transactions_category_fk FOREIGN KEY (category_id, workspace_id)
          REFERENCES categories (id, workspace_id),
        CONSTRAINT transactions_account_fk FOREIGN KEY (account_id, workspace_id)
          REFERENCES accounts (id, workspace_id),
        CONSTRAINT transactions_transfer_fk FOREIGN KEY (transfer_id, workspace_id)
          REFERENCES transfers (id, workspace_id),
        CONSTRAINT transactions_type_valid CHECK (type IN ('income', 'expense')),
        CONSTRAINT transactions_amount_positive CHECK (amount_cents > 0),
        CONSTRAINT transactions_status_valid CHECK (
          status IN ('pending', 'canceled')
          OR (type = 'expense' AND status = 'paid')
          OR (type = 'income' AND status = 'received')
        ),
        CONSTRAINT transactions_fee_is_expense CHECK (transfer_id IS NULL OR type = 'expense')
      )
    `);
    await queryRunner.query(
      // Uma tarifa ativa por transferência (canceladas ficam no histórico).
      "CREATE UNIQUE INDEX transactions_transfer_unique ON transactions (transfer_id) WHERE transfer_id IS NOT NULL AND status <> 'canceled'",
    );
    await queryRunner.query(
      'CREATE INDEX transactions_date_idx ON transactions (workspace_id, date)',
    );
    await queryRunner.query(
      "CREATE INDEX transactions_pending_due_idx ON transactions (workspace_id, due_date) WHERE status = 'pending'",
    );
    await queryRunner.query(
      'CREATE INDEX transactions_category_idx ON transactions (workspace_id, category_id)',
    );
    await queryRunner.query(
      'CREATE INDEX transactions_account_idx ON transactions (workspace_id, account_id)',
    );
    // RF036: pesquisa em descrição e observações (ILIKE acelerado por trigramas).
    await queryRunner.query(
      'CREATE INDEX transactions_description_trgm ON transactions USING gin (description gin_trgm_ops)',
    );
    await queryRunner.query(
      'CREATE INDEX transactions_notes_trgm ON transactions USING gin (notes gin_trgm_ops)',
    );

    await queryRunner.query(`
      CREATE TABLE settlements (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        transaction_id uuid NOT NULL,
        account_id uuid NOT NULL,
        amount_cents bigint NOT NULL,
        settled_on date NOT NULL,
        reversed_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT settlements_id_workspace_unique UNIQUE (id, workspace_id),
        CONSTRAINT settlements_transaction_fk FOREIGN KEY (transaction_id, workspace_id)
          REFERENCES transactions (id, workspace_id),
        CONSTRAINT settlements_account_fk FOREIGN KEY (account_id, workspace_id)
          REFERENCES accounts (id, workspace_id),
        CONSTRAINT settlements_amount_positive CHECK (amount_cents > 0)
      )
    `);
    await queryRunner.query(
      'CREATE INDEX settlements_transaction_idx ON settlements (transaction_id)',
    );

    await queryRunner.query(`
      CREATE TABLE adjustments (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        account_id uuid NOT NULL,
        amount_cents bigint NOT NULL,
        date date NOT NULL,
        reason varchar(200) NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT adjustments_id_workspace_unique UNIQUE (id, workspace_id),
        CONSTRAINT adjustments_account_fk FOREIGN KEY (account_id, workspace_id)
          REFERENCES accounts (id, workspace_id),
        CONSTRAINT adjustments_amount_not_zero CHECK (amount_cents <> 0),
        CONSTRAINT adjustments_reason_present CHECK (length(trim(reason)) > 0)
      )
    `);
    await queryRunner.query('CREATE INDEX adjustments_account_idx ON adjustments (account_id)');

    await queryRunner.query(`
      CREATE TABLE account_entries (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        account_id uuid NOT NULL,
        amount_cents bigint NOT NULL,
        entry_date date NOT NULL,
        kind varchar(12) NOT NULL,
        settlement_id uuid,
        transfer_id uuid,
        adjustment_id uuid,
        reverses_entry_id uuid UNIQUE REFERENCES account_entries (id),
        -- clock_timestamp: ordem real mesmo entre entradas da mesma transação.
        created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
        CONSTRAINT account_entries_account_fk FOREIGN KEY (account_id, workspace_id)
          REFERENCES accounts (id, workspace_id),
        CONSTRAINT account_entries_settlement_fk FOREIGN KEY (settlement_id, workspace_id)
          REFERENCES settlements (id, workspace_id),
        CONSTRAINT account_entries_transfer_fk FOREIGN KEY (transfer_id, workspace_id)
          REFERENCES transfers (id, workspace_id),
        CONSTRAINT account_entries_adjustment_fk FOREIGN KEY (adjustment_id, workspace_id)
          REFERENCES adjustments (id, workspace_id),
        CONSTRAINT account_entries_amount_not_zero CHECK (amount_cents <> 0),
        CONSTRAINT account_entries_source_matches_kind CHECK (
          (kind = 'settlement' AND settlement_id IS NOT NULL AND transfer_id IS NULL AND adjustment_id IS NULL)
          OR (kind = 'transfer' AND transfer_id IS NOT NULL AND settlement_id IS NULL AND adjustment_id IS NULL)
          OR (kind = 'adjustment' AND adjustment_id IS NOT NULL AND settlement_id IS NULL AND transfer_id IS NULL)
        )
      )
    `);
    await queryRunner.query(
      'CREATE INDEX account_entries_account_date_idx ON account_entries (workspace_id, account_id, entry_date)',
    );
    await queryRunner.query(
      'CREATE INDEX account_entries_settlement_idx ON account_entries (settlement_id)',
    );
    await queryRunner.query(
      'CREATE INDEX account_entries_transfer_idx ON account_entries (transfer_id)',
    );
    await queryRunner.query(`
      CREATE FUNCTION account_entries_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'account_entries is append-only: use a compensating entry'
          USING ERRCODE = 'restrict_violation';
      END
      $$
    `);
    await queryRunner.query(`
      CREATE TRIGGER account_entries_no_update BEFORE UPDATE ON account_entries
        FOR EACH ROW EXECUTE FUNCTION account_entries_append_only()
    `);

    // Categorias padrão (plano §9.4, Q-10). Subcategorias herdam cor e ícone da superior,
    // salvo quando um ícone próprio ajuda a reconhecê-las.
    await queryRunner.query(`
      CREATE FUNCTION seed_default_categories(target_workspace uuid) RETURNS void LANGUAGE plpgsql AS $$
      DECLARE
        item record;
        parent uuid;
      BEGIN
        FOR item IN
          SELECT * FROM (VALUES
            (1, 'expense', 'Moradia', NULL, 'blue', 'house'),
            (2, 'expense', 'Aluguel', 'Moradia', 'blue', 'house'),
            (3, 'expense', 'Condomínio', 'Moradia', 'blue', 'house'),
            (4, 'expense', 'Energia', 'Moradia', 'blue', 'zap'),
            (5, 'expense', 'Água', 'Moradia', 'blue', 'droplet'),
            (6, 'expense', 'Internet', 'Moradia', 'blue', 'wifi'),
            (7, 'expense', 'Alimentação', NULL, 'orange', 'utensils'),
            (8, 'expense', 'Supermercado', 'Alimentação', 'orange', 'shopping-cart'),
            (9, 'expense', 'Restaurantes', 'Alimentação', 'orange', 'utensils'),
            (10, 'expense', 'Delivery', 'Alimentação', 'orange', 'smartphone'),
            (11, 'expense', 'Padaria', 'Alimentação', 'orange', 'store'),
            (12, 'expense', 'Transporte', NULL, 'sky', 'car'),
            (13, 'expense', 'Combustível', 'Transporte', 'sky', 'fuel'),
            (14, 'expense', 'Transporte público', 'Transporte', 'sky', 'bus'),
            (15, 'expense', 'Aplicativos', 'Transporte', 'sky', 'smartphone'),
            (16, 'expense', 'Manutenção', 'Transporte', 'sky', 'wrench'),
            (17, 'expense', 'Saúde', NULL, 'rose', 'heart-pulse'),
            (18, 'expense', 'Plano de saúde', 'Saúde', 'rose', 'heart-pulse'),
            (19, 'expense', 'Farmácia', 'Saúde', 'rose', 'pill'),
            (20, 'expense', 'Consultas', 'Saúde', 'rose', 'heart-pulse'),
            (21, 'expense', 'Educação', NULL, 'violet', 'graduation-cap'),
            (22, 'expense', 'Lazer', NULL, 'pink', 'gamepad-2'),
            (23, 'expense', 'Compras', NULL, 'amber', 'shopping-bag'),
            (24, 'expense', 'Assinaturas', NULL, 'teal', 'repeat'),
            (25, 'expense', 'Tarifas bancárias', NULL, 'slate', 'landmark'),
            (26, 'expense', 'Juros e encargos', NULL, 'slate', 'percent'),
            (27, 'expense', 'Impostos', NULL, 'slate', 'receipt'),
            (28, 'income', 'Salário', NULL, 'emerald', 'briefcase'),
            (29, 'income', 'Trabalho autônomo', NULL, 'teal', 'laptop'),
            (30, 'income', 'Vendas', NULL, 'sky', 'store'),
            (31, 'income', 'Serviços', NULL, 'blue', 'wrench'),
            (32, 'income', 'Rendimentos', NULL, 'violet', 'trending-up'),
            (33, 'income', 'Reembolsos', NULL, 'amber', 'undo-2')
          ) AS t (ord, type, name, parent_name, color, icon)
          ORDER BY ord
        LOOP
          parent := NULL;
          IF item.parent_name IS NOT NULL THEN
            SELECT id INTO parent FROM categories
              WHERE workspace_id = target_workspace AND type = item.type
                AND parent_id IS NULL AND name = item.parent_name;
          END IF;
          INSERT INTO categories (workspace_id, parent_id, type, name, color, icon)
            VALUES (target_workspace, parent, item.type, item.name, item.color, item.icon);
        END LOOP;

        -- "Outros" (RN017): sempre disponível, um por tipo.
        INSERT INTO categories (workspace_id, type, name, color, icon, is_system) VALUES
          (target_workspace, 'expense', 'Outros', 'slate', 'circle-ellipsis', true),
          (target_workspace, 'income', 'Outros', 'slate', 'circle-ellipsis', true);
      END
      $$
    `);
    await queryRunner.query('SELECT seed_default_categories(id) FROM workspaces');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP FUNCTION IF EXISTS seed_default_categories(uuid)');
    await queryRunner.query('DROP TABLE IF EXISTS account_entries');
    await queryRunner.query('DROP FUNCTION IF EXISTS account_entries_append_only()');
    await queryRunner.query('DROP TABLE IF EXISTS adjustments');
    await queryRunner.query('DROP TABLE IF EXISTS settlements');
    await queryRunner.query('DROP TABLE IF EXISTS transactions');
    await queryRunner.query('DROP TABLE IF EXISTS transfers');
    await queryRunner.query('DROP TABLE IF EXISTS categories');
    await queryRunner.query('DROP FUNCTION IF EXISTS categories_check_hierarchy()');
    await queryRunner.query('DROP TABLE IF EXISTS accounts');
    await queryRunner.query('ALTER TABLE audit_events ALTER COLUMN created_at SET DEFAULT now()');
  }
}
