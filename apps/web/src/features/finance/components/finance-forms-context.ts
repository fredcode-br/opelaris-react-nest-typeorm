import type {
  CategoryType,
  PurchaseDetail,
  RecurrenceDetail,
  TransactionDetail,
  Transfer,
} from '@opelaris/shared';
import { createContext, use } from 'react';

/** Valores para pré-preencher um novo lançamento (duplicação — RF035, RF049). */
export interface TransactionDraft {
  type: CategoryType;
  description?: string;
  amountCents?: number | null;
  categoryId?: string | null;
  accountId?: string | null;
  notes?: string | null;
  personId?: string | null;
  date?: string;
  settled?: boolean;
}

export interface TransferDraft {
  fromAccountId?: string | null;
  toAccountId?: string | null;
  amountCents?: number | null;
  description?: string | null;
  notes?: string | null;
  feeCents?: number | null;
  feeCategoryId?: string | null;
}

/** Pré-preenchimento de uma compra no cartão (cartão da tela atual ou duplicação). */
export interface PurchaseDraft {
  cardId?: string | null;
  description?: string;
  totalCents?: number | null;
  installments?: number;
  categoryId?: string | null;
  notes?: string | null;
  personId?: string | null;
  date?: string;
}

/** Pré-preenchimento de uma recorrência, no cartão ou numa conta. */
export interface RecurrenceDraft {
  target: 'card' | 'account';
  type?: CategoryType;
  cardId?: string | null;
  accountId?: string | null;
  description?: string;
  amountCents?: number | null;
  categoryId?: string | null;
  notes?: string | null;
  personId?: string | null;
  date?: string;
  /** Conta: o que venceu até hoje já foi pago ou recebido. */
  pastSettled?: boolean;
}

export type FinanceSheet =
  | { kind: 'transaction-form'; draft: TransactionDraft }
  | { kind: 'transaction-edit'; transaction: TransactionDetail }
  | { kind: 'transaction-detail'; id: string }
  | { kind: 'transfer-form'; draft: TransferDraft }
  | { kind: 'transfer-edit'; transfer: Transfer }
  | { kind: 'transfer-detail'; id: string }
  | { kind: 'purchase-form'; draft: PurchaseDraft }
  | { kind: 'purchase-edit'; purchase: PurchaseDetail }
  | { kind: 'purchase-detail'; id: string }
  | { kind: 'invoice-detail'; id: string }
  | { kind: 'recurrence-form'; draft: RecurrenceDraft }
  | { kind: 'recurrence-edit'; recurrence: RecurrenceDetail }
  | { kind: 'recurrence-detail'; id: string }
  | { kind: 'person-detail'; id: string };

export interface FinanceFormsValue {
  open: (sheet: FinanceSheet) => void;
  close: () => void;
}

export const FinanceFormsContext = createContext<FinanceFormsValue | null>(null);

/** Abre formulários e detalhes financeiros de qualquer tela (inclusive o lançamento rápido). */
export function useFinanceForms(): FinanceFormsValue {
  const context = use(FinanceFormsContext);
  if (!context) throw new Error('useFinanceForms deve ser usado dentro de <FinanceFormsProvider>.');
  return context;
}
