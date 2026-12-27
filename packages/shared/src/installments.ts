import { splitInstallments, type Cents } from './money.js';
import { occurrenceDate } from './recurrence.js';

/** Parcelamento de uma receita ou despesa de conta, a partir da parcela atual (Q-35). */
export interface InstallmentPlan {
  /** Primeira parcela a lançar: as anteriores já foram quitadas fora do Opelaris. */
  current: number;
  count: number;
  /** O valor informado é o de cada parcela ou o total, contando as já quitadas. */
  amountIs: 'installment' | 'total';
}

export interface PlannedInstallment {
  number: number;
  amountCents: Cents;
  /** Meses depois da parcela atual. */
  offset: number;
}

/** Da parcela atual até a última. No total, a divisão é a mesma do cartão (RN007, RN025). */
export function planInstallments(amountCents: Cents, plan: InstallmentPlan): PlannedInstallment[] {
  const { current, count, amountIs } = plan;
  const amounts =
    amountIs === 'total'
      ? splitInstallments(amountCents, count)
      : Array.from({ length: count }, () => amountCents);
  return amounts
    .slice(current - 1)
    .map((amount, offset) => ({ number: current + offset, amountCents: amount, offset }));
}

/** Data de uma parcela: mesmo dia, meses depois; dia inexistente vira o último do mês (RN026). */
export const installmentDate = (firstDate: string, offset: number): string =>
  occurrenceDate(firstDate, 'monthly', offset);
