import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Crédito (plano §9.3): cartões, ciclos, faturas, compras, itens de fatura e pagamentos.
 *
 * - Compras não tocam no ledger (RN002): só o pagamento de fatura gera entrada na conta
 *   (RN004), e ele não é despesa (RN005).
 * - Total, pago, restante, status da fatura e limite disponível são calculados, nunca gravados.
 * - `card_cycles` guarda os segmentos de ciclo (RN023, Q-16): cada um vale para os
 *   fechamentos posteriores a `applies_after`.
 * - Parcelas "pagas fora do Opelaris" (Q-18) ficam sem fatura (`invoice_id` nulo).
 */
export class CreditCards1797465600000 implements MigrationInterface {
  name = 'CreditCards1797465600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE credit_cards (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        name varchar(60) NOT NULL,
        institution varchar(80),
        brand varchar(20) NOT NULL,
        limit_cents bigint NOT NULL,
        closing_day smallint NOT NULL,
        due_day smallint NOT NULL,
        default_account_id uuid,
        color varchar(20) NOT NULL,
        icon varchar(40) NOT NULL,
        description varchar(255),
        archived_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        version integer NOT NULL DEFAULT 1,
        CONSTRAINT credit_cards_id_workspace_unique UNIQUE (id, workspace_id),
        CONSTRAINT credit_cards_default_account_fk FOREIGN KEY (default_account_id, workspace_id)
          REFERENCES accounts (id, workspace_id) ON DELETE SET NULL (default_account_id),
        CONSTRAINT credit_cards_brand_valid
          CHECK (brand IN ('visa', 'mastercard', 'elo', 'amex', 'hipercard', 'other')),
        CONSTRAINT credit_cards_limit_positive CHECK (limit_cents > 0),
        CONSTRAINT credit_cards_days_valid
          CHECK (closing_day BETWEEN 1 AND 31 AND due_day BETWEEN 1 AND 31)
      )
    `);
    await queryRunner.query(
      'CREATE UNIQUE INDEX credit_cards_name_unique ON credit_cards (workspace_id, lower(name)) WHERE archived_at IS NULL',
    );

    await queryRunner.query(`
      CREATE TABLE card_cycles (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        card_id uuid NOT NULL,
        closing_day smallint NOT NULL,
        due_day smallint NOT NULL,
        applies_after date,
        created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
        CONSTRAINT card_cycles_card_fk FOREIGN KEY (card_id, workspace_id)
          REFERENCES credit_cards (id, workspace_id) ON DELETE CASCADE,
        CONSTRAINT card_cycles_days_valid
          CHECK (closing_day BETWEEN 1 AND 31 AND due_day BETWEEN 1 AND 31)
      )
    `);
    await queryRunner.query(
      'CREATE UNIQUE INDEX card_cycles_segment_unique ON card_cycles (card_id, applies_after) NULLS NOT DISTINCT',
    );

    // Unicidade adiada: ao mudar o ciclo (Q-16), faturas abertas/futuras trocam de data
    // em sequência dentro da mesma transação.
    await queryRunner.query(`
      CREATE TABLE invoices (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        card_id uuid NOT NULL,
        closing_date date NOT NULL,
        due_date date NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT invoices_id_workspace_unique UNIQUE (id, workspace_id),
        CONSTRAINT invoices_card_fk FOREIGN KEY (card_id, workspace_id)
          REFERENCES credit_cards (id, workspace_id),
        CONSTRAINT invoices_cycle_unique UNIQUE (card_id, closing_date) DEFERRABLE INITIALLY DEFERRED,
        CONSTRAINT invoices_due_after_closing CHECK (due_date > closing_date)
      )
    `);

    await queryRunner.query(`
      CREATE TABLE purchases (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        card_id uuid NOT NULL,
        category_id uuid NOT NULL,
        description varchar(120) NOT NULL,
        total_cents bigint NOT NULL,
        purchase_date date NOT NULL,
        installments_count smallint NOT NULL,
        paid_outside_count smallint NOT NULL DEFAULT 0,
        notes varchar(1000),
        status varchar(10) NOT NULL DEFAULT 'active',
        canceled_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        version integer NOT NULL DEFAULT 1,
        CONSTRAINT purchases_id_workspace_unique UNIQUE (id, workspace_id),
        CONSTRAINT purchases_card_fk FOREIGN KEY (card_id, workspace_id)
          REFERENCES credit_cards (id, workspace_id),
        CONSTRAINT purchases_category_fk FOREIGN KEY (category_id, workspace_id)
          REFERENCES categories (id, workspace_id),
        CONSTRAINT purchases_total_covers_installments CHECK (total_cents >= installments_count),
        CONSTRAINT purchases_installments_valid CHECK (installments_count BETWEEN 1 AND 48),
        CONSTRAINT purchases_paid_outside_valid
          CHECK (paid_outside_count BETWEEN 0 AND installments_count),
        CONSTRAINT purchases_status_valid CHECK (status IN ('active', 'canceled'))
      )
    `);
    await queryRunner.query(
      'CREATE INDEX purchases_card_date_idx ON purchases (workspace_id, card_id, purchase_date)',
    );
    await queryRunner.query(
      'CREATE INDEX purchases_category_idx ON purchases (workspace_id, category_id)',
    );
    await queryRunner.query(
      'CREATE INDEX purchases_description_trgm ON purchases USING gin (description gin_trgm_ops)',
    );

    await queryRunner.query(`
      CREATE TABLE invoice_items (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        card_id uuid NOT NULL,
        invoice_id uuid,
        kind varchar(12) NOT NULL,
        purchase_id uuid,
        installment_number smallint,
        amount_cents bigint NOT NULL,
        category_id uuid NOT NULL,
        description varchar(120) NOT NULL,
        anticipated_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
        CONSTRAINT invoice_items_card_fk FOREIGN KEY (card_id, workspace_id)
          REFERENCES credit_cards (id, workspace_id),
        CONSTRAINT invoice_items_invoice_fk FOREIGN KEY (invoice_id, workspace_id)
          REFERENCES invoices (id, workspace_id),
        CONSTRAINT invoice_items_purchase_fk FOREIGN KEY (purchase_id, workspace_id)
          REFERENCES purchases (id, workspace_id),
        CONSTRAINT invoice_items_category_fk FOREIGN KEY (category_id, workspace_id)
          REFERENCES categories (id, workspace_id),
        CONSTRAINT invoice_items_kind_valid CHECK (
          (kind = 'installment' AND purchase_id IS NOT NULL AND installment_number >= 1 AND amount_cents > 0)
          OR (kind = 'charge' AND purchase_id IS NULL AND installment_number IS NULL
              AND invoice_id IS NOT NULL AND amount_cents > 0)
          OR (kind = 'credit' AND installment_number IS NULL AND invoice_id IS NOT NULL AND amount_cents < 0)
        )
      )
    `);
    await queryRunner.query(
      "CREATE UNIQUE INDEX invoice_items_installment_unique ON invoice_items (purchase_id, installment_number) WHERE kind = 'installment'",
    );
    await queryRunner.query('CREATE INDEX invoice_items_invoice_idx ON invoice_items (invoice_id)');
    await queryRunner.query(
      'CREATE INDEX invoice_items_purchase_idx ON invoice_items (purchase_id)',
    );
    await queryRunner.query(
      'CREATE INDEX invoice_items_card_idx ON invoice_items (workspace_id, card_id)',
    );

    await queryRunner.query(`
      CREATE TABLE invoice_payments (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        invoice_id uuid NOT NULL,
        account_id uuid NOT NULL,
        amount_cents bigint NOT NULL,
        paid_on date NOT NULL,
        reversed_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
        CONSTRAINT invoice_payments_id_workspace_unique UNIQUE (id, workspace_id),
        CONSTRAINT invoice_payments_invoice_fk FOREIGN KEY (invoice_id, workspace_id)
          REFERENCES invoices (id, workspace_id),
        CONSTRAINT invoice_payments_account_fk FOREIGN KEY (account_id, workspace_id)
          REFERENCES accounts (id, workspace_id),
        CONSTRAINT invoice_payments_amount_positive CHECK (amount_cents > 0)
      )
    `);
    await queryRunner.query(
      'CREATE INDEX invoice_payments_invoice_idx ON invoice_payments (invoice_id)',
    );

    // Ledger: o pagamento de fatura é a quarta origem de movimentação de conta.
    await queryRunner.query('ALTER TABLE account_entries ADD COLUMN invoice_payment_id uuid');
    await queryRunner.query(`
      ALTER TABLE account_entries
        ADD CONSTRAINT account_entries_invoice_payment_fk FOREIGN KEY (invoice_payment_id, workspace_id)
          REFERENCES invoice_payments (id, workspace_id)
    `);
    await queryRunner.query(
      'ALTER TABLE account_entries DROP CONSTRAINT account_entries_source_matches_kind',
    );
    await queryRunner.query(`
      ALTER TABLE account_entries ADD CONSTRAINT account_entries_source_matches_kind CHECK (
        num_nonnulls(settlement_id, transfer_id, adjustment_id, invoice_payment_id) = 1
        AND (
          (kind = 'settlement' AND settlement_id IS NOT NULL)
          OR (kind = 'transfer' AND transfer_id IS NOT NULL)
          OR (kind = 'adjustment' AND adjustment_id IS NOT NULL)
          OR (kind = 'invoice_payment' AND invoice_payment_id IS NOT NULL)
        )
      )
    `);
    await queryRunner.query('ALTER TABLE account_entries ALTER COLUMN kind TYPE varchar(16)');
    await queryRunner.query(
      'CREATE INDEX account_entries_invoice_payment_idx ON account_entries (invoice_payment_id)',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query("DELETE FROM account_entries WHERE kind = 'invoice_payment'");
    await queryRunner.query('DROP INDEX IF EXISTS account_entries_invoice_payment_idx');
    await queryRunner.query(
      'ALTER TABLE account_entries DROP CONSTRAINT account_entries_source_matches_kind',
    );
    await queryRunner.query(
      'ALTER TABLE account_entries DROP CONSTRAINT account_entries_invoice_payment_fk',
    );
    await queryRunner.query('ALTER TABLE account_entries DROP COLUMN invoice_payment_id');
    await queryRunner.query('ALTER TABLE account_entries ALTER COLUMN kind TYPE varchar(12)');
    await queryRunner.query(`
      ALTER TABLE account_entries ADD CONSTRAINT account_entries_source_matches_kind CHECK (
        (kind = 'settlement' AND settlement_id IS NOT NULL AND transfer_id IS NULL AND adjustment_id IS NULL)
        OR (kind = 'transfer' AND transfer_id IS NOT NULL AND settlement_id IS NULL AND adjustment_id IS NULL)
        OR (kind = 'adjustment' AND adjustment_id IS NOT NULL AND settlement_id IS NULL AND transfer_id IS NULL)
      )
    `);
    await queryRunner.query('DROP TABLE IF EXISTS invoice_payments');
    await queryRunner.query('DROP TABLE IF EXISTS invoice_items');
    await queryRunner.query('DROP TABLE IF EXISTS purchases');
    await queryRunner.query('DROP TABLE IF EXISTS invoices');
    await queryRunner.query('DROP TABLE IF EXISTS card_cycles');
    await queryRunner.query('DROP TABLE IF EXISTS credit_cards');
  }
}
