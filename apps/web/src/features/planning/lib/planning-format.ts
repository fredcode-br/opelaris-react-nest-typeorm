import {
  type Budget,
  type CategoryFactSource,
  type ExpenseLimit,
  formatBRL,
  sumCents,
} from '@opelaris/shared';
import type { CategorySlice } from '@/components/charts/category-donut';
import { CATEGORICAL_SLOTS } from '@/components/charts/chart-format';
import { categoryLabel } from '@/lib/category-label';

export type CompareOption = 'previous' | 'last_year' | 'none';

export const COMPARE_LABELS: Record<CompareOption, string> = {
  previous: 'Mês anterior',
  last_year: 'Mesmo mês do ano passado',
  none: 'Não comparar',
};

export const FACT_SOURCE_LABELS: Record<CategoryFactSource, string> = {
  settlement: 'Pagamento',
  pending: 'Pendente',
  installment: 'Parcela no cartão',
  charge: 'Lançamento na fatura',
  credit: 'Crédito na fatura',
  adjustment: 'Ajuste na fatura',
};

/** Variação em relação ao período de comparação (texto já pronto para leitura). */
export function variationText(currentCents: number, compareCents: number | null): string | null {
  if (compareCents === null) return null;
  const diff = currentCents - compareCents;
  if (diff === 0) return 'Igual ao período comparado';
  const direction = diff > 0 ? 'a mais' : 'a menos';
  if (compareCents <= 0) return `${formatBRL(Math.abs(diff))} ${direction}`;
  const percent = Math.round((Math.abs(diff) * 100) / compareCents);
  return `${formatBRL(Math.abs(diff))} ${direction} (${diff > 0 ? '+' : '−'}${percent}%)`;
}

interface SliceSource {
  id: string;
  label: string;
  valueCents: number;
}

/**
 * Até 7 categorias com maior valor + "Outras". As cores seguem a ordem do cadastro
 * de categorias (não o ranking do mês), para a mesma categoria manter a cor.
 */
export function categorySlices(items: SliceSource[], categoryOrder: string[]): CategorySlice[] {
  const positive = items.filter((item) => item.valueCents > 0);
  const byValue = [...positive].sort((a, b) => b.valueCents - a.valueCents);
  const limit = byValue.length > CATEGORICAL_SLOTS ? CATEGORICAL_SLOTS - 1 : CATEGORICAL_SLOTS;
  const kept = byValue.slice(0, limit);
  const rest = byValue.slice(limit);
  const order = (id: string) => {
    const index = categoryOrder.indexOf(id);
    return index === -1 ? Number.MAX_SAFE_INTEGER : index;
  };
  const slots = new Map(
    [...kept].sort((a, b) => order(a.id) - order(b.id)).map((item, index) => [item.id, index + 1]),
  );
  const slices: CategorySlice[] = kept.map((item) => ({
    ...item,
    colorSlot: slots.get(item.id) ?? 0,
  }));
  if (rest.length > 0) {
    slices.push({
      id: '__other__',
      label: `Outras (${rest.length})`,
      valueCents: sumCents(rest.map((item) => item.valueCents)),
      colorSlot: 0,
      grouped: rest.map((item) => ({ ...item, colorSlot: 0 })),
    });
  }
  return slices;
}

/** Limites do mês que pedem atenção (Q-19: só pelo utilizado). */
export function alertingLimits(budgets: Budget[]): ExpenseLimit[] {
  return budgets.filter(
    (item): item is ExpenseLimit => item.kind === 'expense_limit' && item.status !== 'within',
  );
}

const ALERT_RANK: Record<ExpenseLimit['status'], number> = {
  within: 0,
  warning: 1,
  reached: 2,
  exceeded: 3,
};
export const alertRank = (status: ExpenseLimit['status']) => ALERT_RANK[status];

export function alertMessage(limit: ExpenseLimit): string {
  const name = categoryLabel(limit.category);
  switch (limit.status) {
    case 'warning':
      return `${name}: você já usou ${limit.percent}% do limite.`;
    case 'reached':
      return `${name}: limite atingido (${formatBRL(limit.amountCents)}).`;
    case 'exceeded':
      return `${name}: limite excedido em ${formatBRL(limit.usedCents - limit.amountCents)}.`;
    default:
      return `${name}: dentro do limite.`;
  }
}
