import type { CategoryType, TransactionDetail, Transfer } from '@opelaris/shared';
import { createContext, use } from 'react';

/** Valores para pré-preencher um novo lançamento (duplicação — RF035, RF049). */
export interface TransactionDraft {
  type: CategoryType;
  description?: string;
  amountCents?: number | null;
  categoryId?: string | null;
  accountId?: string | null;
  notes?: string | null;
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

export type FinanceSheet =
  | { kind: 'transaction-form'; draft: TransactionDraft }
  | { kind: 'transaction-edit'; transaction: TransactionDetail }
  | { kind: 'transaction-detail'; id: string }
  | { kind: 'transfer-form'; draft: TransferDraft }
  | { kind: 'transfer-edit'; transfer: Transfer }
  | { kind: 'transfer-detail'; id: string };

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
