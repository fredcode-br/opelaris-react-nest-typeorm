import type {
  AccountType,
  BudgetKind,
  CardBrand,
  PurchaseStatus,
  RecurrenceFrequency,
  RecurrenceStatus,
  ReminderStatus,
  CategoryType,
  ColorName,
  IconName,
  TransactionStatus,
  TransferStatus,
} from '@opelaris/shared';
import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';
import { centsTransformer } from './money.js';

@Entity({ name: 'accounts' })
export class Account {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'workspace_id', type: 'uuid' }) workspaceId!: string;
  @Column({ type: 'varchar', length: 60 }) name!: string;
  @Column({ type: 'varchar', length: 20 }) type!: AccountType;
  @Column({ type: 'varchar', length: 80, nullable: true }) institution!: string | null;
  @Column({ name: 'initial_balance_cents', type: 'bigint', transformer: centsTransformer })
  initialBalanceCents!: number;
  @Column({ name: 'initial_balance_date', type: 'date' }) initialBalanceDate!: string;
  @Column({ type: 'varchar', length: 20 }) color!: ColorName;
  @Column({ type: 'varchar', length: 40 }) icon!: IconName;
  @Column({ type: 'varchar', length: 255, nullable: true }) description!: string | null;
  @Column({ name: 'archived_at', type: 'timestamptz', nullable: true }) archivedAt!: Date | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt!: Date;
  @VersionColumn() version!: number;
}

@Entity({ name: 'categories' })
export class Category {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'workspace_id', type: 'uuid' }) workspaceId!: string;
  @Column({ name: 'parent_id', type: 'uuid', nullable: true }) parentId!: string | null;
  @Column({ type: 'varchar', length: 10 }) type!: CategoryType;
  @Column({ type: 'varchar', length: 60 }) name!: string;
  @Column({ type: 'varchar', length: 20 }) color!: ColorName;
  @Column({ type: 'varchar', length: 40 }) icon!: IconName;
  @Column({ type: 'varchar', length: 255, nullable: true }) description!: string | null;
  @Column({ name: 'is_system', type: 'boolean', default: false }) isSystem!: boolean;
  @Column({ name: 'archived_at', type: 'timestamptz', nullable: true }) archivedAt!: Date | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt!: Date;
  @VersionColumn() version!: number;
}

@Entity({ name: 'transactions' })
export class Transaction {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'workspace_id', type: 'uuid' }) workspaceId!: string;
  @Column({ type: 'varchar', length: 10 }) type!: CategoryType;
  @Column({ type: 'varchar', length: 120 }) description!: string;
  @Column({ name: 'amount_cents', type: 'bigint', transformer: centsTransformer })
  amountCents!: number;
  @Column({ name: 'category_id', type: 'uuid' }) categoryId!: string;
  @Column({ name: 'account_id', type: 'uuid' }) accountId!: string;
  @Column({ type: 'date' }) date!: string;
  @Column({ name: 'due_date', type: 'date' }) dueDate!: string;
  @Column({ type: 'varchar', length: 10 }) status!: TransactionStatus;
  @Column({ type: 'varchar', length: 1000, nullable: true }) notes!: string | null;
  @Column({ name: 'person_id', type: 'uuid', nullable: true }) personId!: string | null;
  @Column({ name: 'transfer_id', type: 'uuid', nullable: true }) transferId!: string | null;
  /** Receita a receber de compras no cartão feitas por outra pessoa: cartão e fatura (Q-32). */
  @Column({ name: 'card_id', type: 'uuid', nullable: true }) cardId!: string | null;
  @Column({ name: 'invoice_id', type: 'uuid', nullable: true }) invoiceId!: string | null;
  @Column({ name: 'recurrence_id', type: 'uuid', nullable: true }) recurrenceId!: string | null;
  /** Data da série que gerou o lançamento: única por recorrência, mesmo se as datas mudarem. */
  @Column({ name: 'occurrence_date', type: 'date', nullable: true })
  occurrenceDate!: string | null;
  /** Parcelas da mesma compra ou venda compartilham o grupo (Q-35). */
  @Column({ name: 'installment_group_id', type: 'uuid', nullable: true })
  installmentGroupId!: string | null;
  @Column({ name: 'installment_number', type: 'smallint', nullable: true })
  installmentNumber!: number | null;
  @Column({ name: 'installments_count', type: 'smallint', nullable: true })
  installmentsCount!: number | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt!: Date;
  @VersionColumn() version!: number;
}

@Entity({ name: 'settlements' })
export class Settlement {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'workspace_id', type: 'uuid' }) workspaceId!: string;
  @Column({ name: 'transaction_id', type: 'uuid' }) transactionId!: string;
  @Column({ name: 'account_id', type: 'uuid' }) accountId!: string;
  @Column({ name: 'amount_cents', type: 'bigint', transformer: centsTransformer })
  amountCents!: number;
  @Column({ name: 'settled_on', type: 'date' }) settledOn!: string;
  @Column({ name: 'reversed_at', type: 'timestamptz', nullable: true }) reversedAt!: Date | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity({ name: 'transfers' })
export class Transfer {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'workspace_id', type: 'uuid' }) workspaceId!: string;
  @Column({ name: 'from_account_id', type: 'uuid' }) fromAccountId!: string;
  @Column({ name: 'to_account_id', type: 'uuid' }) toAccountId!: string;
  @Column({ name: 'amount_cents', type: 'bigint', transformer: centsTransformer })
  amountCents!: number;
  @Column({ type: 'date' }) date!: string;
  @Column({ type: 'varchar', length: 120 }) description!: string;
  @Column({ type: 'varchar', length: 1000, nullable: true }) notes!: string | null;
  @Column({ type: 'varchar', length: 12 }) status!: TransferStatus;
  @Column({ name: 'reversed_at', type: 'timestamptz', nullable: true }) reversedAt!: Date | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt!: Date;
  @VersionColumn() version!: number;
}

@Entity({ name: 'adjustments' })
export class Adjustment {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'workspace_id', type: 'uuid' }) workspaceId!: string;
  @Column({ name: 'account_id', type: 'uuid' }) accountId!: string;
  @Column({ name: 'amount_cents', type: 'bigint', transformer: centsTransformer })
  amountCents!: number;
  @Column({ type: 'date' }) date!: string;
  @Column({ type: 'varchar', length: 200 }) reason!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

export type EntryKind = 'settlement' | 'transfer' | 'adjustment' | 'invoice_payment';

/** Ledger imutável: cada linha altera o saldo de uma conta (ADR-008). */
@Entity({ name: 'account_entries' })
export class AccountEntry {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'workspace_id', type: 'uuid' }) workspaceId!: string;
  @Column({ name: 'account_id', type: 'uuid' }) accountId!: string;
  @Column({ name: 'amount_cents', type: 'bigint', transformer: centsTransformer })
  amountCents!: number;
  @Column({ name: 'entry_date', type: 'date' }) entryDate!: string;
  @Column({ type: 'varchar', length: 12 }) kind!: EntryKind;
  @Column({ name: 'settlement_id', type: 'uuid', nullable: true }) settlementId!: string | null;
  @Column({ name: 'transfer_id', type: 'uuid', nullable: true }) transferId!: string | null;
  @Column({ name: 'adjustment_id', type: 'uuid', nullable: true }) adjustmentId!: string | null;
  @Column({ name: 'invoice_payment_id', type: 'uuid', nullable: true })
  invoicePaymentId!: string | null;
  @Column({ name: 'reverses_entry_id', type: 'uuid', nullable: true })
  reversesEntryId!: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity({ name: 'credit_cards' })
export class CreditCard {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'workspace_id', type: 'uuid' }) workspaceId!: string;
  @Column({ type: 'varchar', length: 60 }) name!: string;
  @Column({ type: 'varchar', length: 80, nullable: true }) institution!: string | null;
  @Column({ type: 'varchar', length: 20 }) brand!: CardBrand;
  @Column({ name: 'limit_cents', type: 'bigint', transformer: centsTransformer })
  limitCents!: number;
  @Column({ name: 'closing_day', type: 'smallint' }) closingDay!: number;
  @Column({ name: 'due_day', type: 'smallint' }) dueDay!: number;
  @Column({ name: 'default_account_id', type: 'uuid', nullable: true })
  defaultAccountId!: string | null;
  @Column({ type: 'varchar', length: 20 }) color!: ColorName;
  @Column({ type: 'varchar', length: 40 }) icon!: IconName;
  @Column({ type: 'varchar', length: 255, nullable: true }) description!: string | null;
  @Column({ name: 'archived_at', type: 'timestamptz', nullable: true }) archivedAt!: Date | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt!: Date;
  @VersionColumn() version!: number;
}

/** Segmento de ciclo: vale para fechamentos depois de `appliesAfter` (RN023, Q-16). */
@Entity({ name: 'card_cycles' })
export class CardCycle {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'workspace_id', type: 'uuid' }) workspaceId!: string;
  @Column({ name: 'card_id', type: 'uuid' }) cardId!: string;
  @Column({ name: 'closing_day', type: 'smallint' }) closingDay!: number;
  @Column({ name: 'due_day', type: 'smallint' }) dueDay!: number;
  @Column({ name: 'applies_after', type: 'date', nullable: true }) appliesAfter!: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity({ name: 'invoices' })
export class Invoice {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'workspace_id', type: 'uuid' }) workspaceId!: string;
  @Column({ name: 'card_id', type: 'uuid' }) cardId!: string;
  @Column({ name: 'closing_date', type: 'date' }) closingDate!: string;
  @Column({ name: 'due_date', type: 'date' }) dueDate!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity({ name: 'purchases' })
export class Purchase {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'workspace_id', type: 'uuid' }) workspaceId!: string;
  @Column({ name: 'card_id', type: 'uuid' }) cardId!: string;
  @Column({ name: 'category_id', type: 'uuid' }) categoryId!: string;
  @Column({ type: 'varchar', length: 120 }) description!: string;
  @Column({ name: 'total_cents', type: 'bigint', transformer: centsTransformer })
  totalCents!: number;
  @Column({ name: 'purchase_date', type: 'date' }) date!: string;
  @Column({ name: 'installments_count', type: 'smallint' }) installments!: number;
  @Column({ name: 'paid_outside_count', type: 'smallint' }) paidOutsideCount!: number;
  @Column({ type: 'varchar', length: 1000, nullable: true }) notes!: string | null;
  @Column({ name: 'person_id', type: 'uuid', nullable: true }) personId!: string | null;
  @Column({ type: 'varchar', length: 10 }) status!: PurchaseStatus;
  @Column({ name: 'canceled_at', type: 'timestamptz', nullable: true }) canceledAt!: Date | null;
  @Column({ name: 'recurrence_id', type: 'uuid', nullable: true }) recurrenceId!: string | null;
  /** Data da série que gerou a compra: única por recorrência (RN026), mesmo se `date` mudar. */
  @Column({ name: 'occurrence_date', type: 'date', nullable: true })
  occurrenceDate!: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt!: Date;
  @VersionColumn() version!: number;
}

/** Recorrência no cartão (Q-27) ou numa conta (Q-33): exatamente um dos dois. */
@Entity({ name: 'recurrences' })
export class Recurrence {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'workspace_id', type: 'uuid' }) workspaceId!: string;
  @Column({ type: 'varchar', length: 10 }) type!: CategoryType;
  @Column({ name: 'card_id', type: 'uuid', nullable: true }) cardId!: string | null;
  @Column({ name: 'account_id', type: 'uuid', nullable: true }) accountId!: string | null;
  @Column({ name: 'category_id', type: 'uuid' }) categoryId!: string;
  @Column({ type: 'varchar', length: 120 }) description!: string;
  @Column({ name: 'amount_cents', type: 'bigint', transformer: centsTransformer })
  amountCents!: number;
  @Column({ type: 'varchar', length: 12 }) frequency!: RecurrenceFrequency;
  @Column({ name: 'start_date', type: 'date' }) startDate!: string;
  /** Início da série atual (muda ao trocar a próxima data ou a frequência). */
  @Column({ name: 'anchor_date', type: 'date' }) anchorDate!: string;
  @Column({ name: 'next_index', type: 'integer' }) nextIndex!: number;
  @Column({ name: 'next_date', type: 'date', nullable: true }) nextDate!: string | null;
  @Column({ name: 'end_date', type: 'date', nullable: true }) endDate!: string | null;
  @Column({ name: 'max_occurrences', type: 'smallint', nullable: true })
  maxOccurrences!: number | null;
  @Column({ name: 'launched_count', type: 'integer' }) launchedCount!: number;
  /** Conta: quantos meses de lançamentos ficam criados à frente (Q-34). */
  @Column({ name: 'months_ahead', type: 'smallint' }) monthsAhead!: number;
  @Column({ type: 'varchar', length: 1000, nullable: true }) notes!: string | null;
  @Column({ name: 'person_id', type: 'uuid', nullable: true }) personId!: string | null;
  @Column({ type: 'varchar', length: 10 }) status!: RecurrenceStatus;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt!: Date;
  @VersionColumn() version!: number;
}

export type InvoiceItemKind = 'installment' | 'charge' | 'credit' | 'adjustment';

@Entity({ name: 'invoice_items' })
export class InvoiceItem {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'workspace_id', type: 'uuid' }) workspaceId!: string;
  @Column({ name: 'card_id', type: 'uuid' }) cardId!: string;
  /** Nulo só para parcela paga fora do Opelaris (Q-18). */
  @Column({ name: 'invoice_id', type: 'uuid', nullable: true }) invoiceId!: string | null;
  @Column({ type: 'varchar', length: 12 }) kind!: InvoiceItemKind;
  @Column({ name: 'purchase_id', type: 'uuid', nullable: true }) purchaseId!: string | null;
  @Column({ name: 'installment_number', type: 'smallint', nullable: true })
  installmentNumber!: number | null;
  /** Créditos são negativos; ajustes (Q-36) podem ter os dois sinais. */
  @Column({ name: 'amount_cents', type: 'bigint', transformer: centsTransformer })
  amountCents!: number;
  @Column({ name: 'category_id', type: 'uuid' }) categoryId!: string;
  @Column({ type: 'varchar', length: 120 }) description!: string;
  @Column({ name: 'anticipated_at', type: 'timestamptz', nullable: true })
  anticipatedAt!: Date | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

@Entity({ name: 'invoice_payments' })
export class InvoicePayment {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'workspace_id', type: 'uuid' }) workspaceId!: string;
  @Column({ name: 'invoice_id', type: 'uuid' }) invoiceId!: string;
  @Column({ name: 'account_id', type: 'uuid' }) accountId!: string;
  @Column({ name: 'amount_cents', type: 'bigint', transformer: centsTransformer })
  amountCents!: number;
  @Column({ name: 'paid_on', type: 'date' }) paidOn!: string;
  @Column({ name: 'reversed_at', type: 'timestamptz', nullable: true }) reversedAt!: Date | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

/** Limite de despesa ou meta de receita de uma categoria num mês (LR011). */
@Entity({ name: 'budgets' })
export class Budget {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'workspace_id', type: 'uuid' }) workspaceId!: string;
  @Column({ name: 'category_id', type: 'uuid' }) categoryId!: string;
  @Column({ type: 'varchar', length: 16 }) kind!: BudgetKind;
  /** Primeiro dia do mês ("AAAA-MM-01"). */
  @Column({ type: 'date' }) month!: string;
  @Column({ name: 'amount_cents', type: 'bigint', transformer: centsTransformer })
  amountCents!: number;
  @Column({ type: 'varchar', length: 255, nullable: true }) description!: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt!: Date;
  @VersionColumn() version!: number;
}

/** Cofrinho: parte do saldo de uma conta separada para um objetivo (Q-30). */
@Entity({ name: 'piggy_banks' })
export class PiggyBank {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'workspace_id', type: 'uuid' }) workspaceId!: string;
  @Column({ name: 'account_id', type: 'uuid' }) accountId!: string;
  @Column({ type: 'varchar', length: 60 }) name!: string;
  @Column({ name: 'target_cents', type: 'bigint', nullable: true, transformer: centsTransformer })
  targetCents!: number | null;
  @Column({ type: 'varchar', length: 20 }) color!: ColorName;
  @Column({ type: 'varchar', length: 40 }) icon!: IconName;
  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true }) closedAt!: Date | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt!: Date;
  @VersionColumn() version!: number;
}

/** Guardado (positivo) ou resgatado (negativo). Imutável; o total guardado é a soma. */
@Entity({ name: 'piggy_bank_entries' })
export class PiggyBankEntry {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'workspace_id', type: 'uuid' }) workspaceId!: string;
  @Column({ name: 'piggy_bank_id', type: 'uuid' }) piggyBankId!: string;
  @Column({ name: 'amount_cents', type: 'bigint', transformer: centsTransformer })
  amountCents!: number;
  @Column({ name: 'entry_date', type: 'date' }) entryDate!: string;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

/** Quem deve pagar movimentações do usuário (Q-31). */
@Entity({ name: 'people' })
export class Person {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'workspace_id', type: 'uuid' }) workspaceId!: string;
  @Column({ type: 'varchar', length: 80 }) name!: string;
  @Column({ type: 'varchar', length: 16 }) phone!: string;
  @Column({ name: 'reminders_enabled', type: 'boolean' }) remindersEnabled!: boolean;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt!: Date;
  @VersionColumn() version!: number;
}

/** Lembrete enviado (ou tentado) a uma pessoa sobre um vencimento. */
@Entity({ name: 'whatsapp_reminders' })
export class WhatsAppReminder {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'workspace_id', type: 'uuid' }) workspaceId!: string;
  @Column({ name: 'person_id', type: 'uuid' }) personId!: string;
  @Column({ name: 'due_date', type: 'date' }) dueDate!: string;
  @Column({ name: 'amount_cents', type: 'bigint', transformer: centsTransformer })
  amountCents!: number;
  @Column({ type: 'varchar', length: 12 }) status!: ReminderStatus;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}

/** Cobrança já lembrada: a chave impede repetir o mesmo vencimento. */
@Entity({ name: 'whatsapp_reminder_items' })
export class WhatsAppReminderItem {
  @PrimaryColumn({ name: 'person_id', type: 'uuid' }) personId!: string;
  @PrimaryColumn({ name: 'item_key', type: 'varchar', length: 120 }) itemKey!: string;
  @Column({ name: 'reminder_id', type: 'uuid' }) reminderId!: string;
}

export const FINANCE_ENTITIES = [
  Account,
  Category,
  Transaction,
  Settlement,
  Transfer,
  Adjustment,
  AccountEntry,
  CreditCard,
  CardCycle,
  Invoice,
  Purchase,
  InvoiceItem,
  InvoicePayment,
  Budget,
  Recurrence,
  PiggyBank,
  PiggyBankEntry,
  Person,
  WhatsAppReminder,
  WhatsAppReminderItem,
];
