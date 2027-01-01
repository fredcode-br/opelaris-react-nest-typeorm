import type { CategoryType } from '../schemas/finance.js';
import type { ExpenseLimitStatus, IncomeGoalStatus } from '../schemas/planning.js';
import type { CategoryRef } from './finance.js';

interface BudgetBase {
  id: string;
  category: CategoryRef;
  /** "AAAA-MM". */
  month: string;
  amountCents: number;
  description: string | null;
  /** Categoria superior: o valor agrega os lançamentos diretos e as subcategorias (RN027). */
  includesSubcategories: boolean;
  /**
   * Subcategoria cuja superior também tem limite/meta no mês: já está contida no valor da
   * superior e não entra de novo nos totais (RN027).
   */
  coveredByParent: boolean;
  /** Percentual realizado do planejado, arredondado para baixo. */
  percent: number;
  version: number;
}

/** Limite de despesa (RF106): utilizado × comprometido × restante (L-2). */
export interface ExpenseLimit extends BudgetBase {
  kind: 'expense_limit';
  /** Pagas no mês + parcelas de cartão da fatura que vence no mês − créditos. */
  usedCents: number;
  /** Despesas pendentes com vencimento no mês (restante a pagar). */
  committedCents: number;
  /** Limite − utilizado − comprometido; negativo = excesso. */
  remainingCents: number;
  /** Calculada só pelo utilizado (Q-19). */
  status: ExpenseLimitStatus;
}

/** Meta de receita (RF134, RN033): recebido × previsto × faltante. */
export interface IncomeGoal extends BudgetBase {
  kind: 'income_goal';
  receivedCents: number;
  /** Receitas pendentes com vencimento no mês. */
  forecastCents: number;
  /** Meta − recebido; negativo = superou a meta. */
  missingCents: number;
  status: IncomeGoalStatus;
}

export type Budget = ExpenseLimit | IncomeGoal;

export interface BudgetMonth {
  month: string;
  expenseLimits: ExpenseLimit[];
  incomeGoals: IncomeGoal[];
  /** Totais sem dupla contagem (RN027). */
  totals: {
    expense: {
      plannedCents: number;
      usedCents: number;
      committedCents: number;
      remainingCents: number;
    };
    income: {
      plannedCents: number;
      receivedCents: number;
      forecastCents: number;
      missingCents: number;
    };
  };
  /** Quantos limites/metas o mês anterior tem (para "Copiar do mês anterior"). */
  previousMonthCount: number;
}

export interface BudgetRepeatResult {
  created: number;
  /** Meses que já tinham limite/meta da categoria e não foram alterados (Q-21). */
  skipped: number;
}

export interface CategoryTotals {
  /** Realizado no mês (Q-2, RN021). */
  realizedCents: number;
  /** Pendente com vencimento no mês. */
  forecastCents: number;
  /** Realizado no mês de comparação; `null` sem comparação. */
  compareRealizedCents: number | null;
}

export interface CategoryAnalysisChild extends CategoryTotals {
  category: CategoryRef;
}

export interface CategoryAnalysisItem extends CategoryTotals {
  /** Categoria superior. */
  category: CategoryRef;
  /** Lançamentos feitos direto na categoria superior. */
  directRealizedCents: number;
  directForecastCents: number;
  children: CategoryAnalysisChild[];
}

/** Gastos (ou receitas) por categoria e subcategoria, sem duplicidade (RF133, US014). */
export interface CategoryAnalysis {
  type: CategoryType;
  month: string;
  compareMonth: string | null;
  totals: CategoryTotals;
  items: CategoryAnalysisItem[];
}

export type CategoryFactSource =
  'settlement' | 'pending' | 'installment' | 'charge' | 'credit' | 'adjustment';

/** Um lançamento que compõe o total de uma categoria no mês (detalhamento). */
export interface CategoryFact {
  id: string;
  date: string;
  description: string;
  amountCents: number;
  status: 'realized' | 'forecast';
  source: CategoryFactSource;
  category: CategoryRef;
  transactionId: string | null;
  purchaseId: string | null;
  invoiceId: string | null;
  installmentNumber: number | null;
  installmentsCount: number | null;
  /** Conta (lançamentos) ou cartão (itens de fatura). */
  sourceName: string;
}
