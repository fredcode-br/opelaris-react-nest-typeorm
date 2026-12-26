import type { AccountRef, CategoryRef } from './finance.js';

/** Realizado e previsto lado a lado (RF059). */
export interface FlowTotals {
  realizedCents: number;
  forecastCents: number;
  /** Realizado no mês de comparação (RF055), quando pedido. */
  compareRealizedCents: number | null;
}

/** Contas a pagar/receber ou faturas: vencem no mês ou já estão atrasadas. */
export interface ObligationTotals {
  count: number;
  remainingCents: number;
  overdueCount: number;
}

export type RecentKind = 'income' | 'expense' | 'transfer' | 'adjustment' | 'invoice_payment';

/** Movimentação recente no saldo das contas (RF058). */
export interface RecentMovement {
  id: string;
  date: string;
  kind: RecentKind;
  description: string;
  /** Positivo = entrada; negativo = saída. */
  amountCents: number;
  account: AccountRef;
  category: CategoryRef | null;
  transactionId: string | null;
  transferId: string | null;
  invoiceId: string | null;
}

/** Indicadores do mês (RF050–RF052, RF055, RF058, RF059). */
export interface DashboardSummary {
  month: string;
  compareMonth: string | null;
  /** Saldo de hoje das contas ativas (Q-23), ou da conta filtrada. */
  balanceCents: number;
  income: FlowTotals;
  expense: FlowTotals;
  /** Resultado = receitas − despesas (transferências nunca entram — CT009). */
  result: { realizedCents: number; projectedCents: number };
  payables: ObligationTotals;
  receivables: ObligationTotals;
  openInvoices: ObligationTotals;
  recent: RecentMovement[];
}

/** Um mês da evolução (RF054): realizado e saldo no fim do mês. */
export interface EvolutionMonth {
  month: string;
  incomeCents: number;
  expenseCents: number;
  /**
   * Saldo das contas no último dia do mês (ou hoje, no mês atual). Nulo antes da primeira
   * conta existir e em meses futuros.
   */
  endBalanceCents: number | null;
}

export interface Evolution {
  months: EvolutionMonth[];
}

export interface ForecastPoint {
  date: string;
  balanceCents: number;
}

/** Previsão de saldo (RF056, RN020): saldo de hoje + entradas − saídas, sem transferências internas. */
export interface Forecast {
  horizon: number;
  from: string;
  to: string;
  startBalanceCents: number;
  endBalanceCents: number;
  incomeCents: number;
  expenseCents: number;
  /** Faturas de cartão pelo restante a pagar — nunca as parcelas de novo (RN020). */
  invoicesCents: number;
  /** Parte de `invoicesCents` que vem de compras recorrentes ainda não lançadas (RF102). */
  recurringCents: number;
  /** Partes de `incomeCents` e `expenseCents` de recorrências em conta ainda não lançadas. */
  recurringIncomeCents: number;
  recurringExpenseCents: number;
  /** Transferências agendadas que entram (+) ou saem (−) das contas consideradas. */
  transfersCents: number;
  /** Pendências vencidas contadas como hoje (Q-22). */
  overdue: { count: number; incomeCents: number; expenseCents: number };
  lowest: ForecastPoint;
  points: ForecastPoint[];
}

export type UpcomingKind = 'income' | 'expense' | 'invoice';

/** Conta ou fatura a vencer ou atrasada (RF057). */
export interface UpcomingItem {
  id: string;
  kind: UpcomingKind;
  description: string;
  dueDate: string;
  /** Quanto falta pagar ou receber. */
  remainingCents: number;
  overdue: boolean;
  /** Conta (lançamentos) ou cartão (faturas). */
  sourceName: string;
  transactionId: string | null;
  invoiceId: string | null;
  cardId: string | null;
}

export interface Upcoming {
  from: string;
  to: string;
  items: UpcomingItem[];
}
