import type { Cents } from '@opelaris/shared';

const compactFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  notation: 'compact',
  maximumFractionDigits: 1,
});

/** Rótulos de eixo compactos ("R$ 1,2 mil"). Só para exibição; nenhum cálculo usa o resultado. */
export function formatCompactBRL(cents: Cents): string {
  return compactFormatter.format(cents / 100);
}

/** Cores categóricas em ordem fixa (slots 1–8). A 9ª série em diante vira "Outros". */
export const CATEGORICAL_SLOTS = 8;

export function chartSlotColor(slot: number): string {
  if (slot < 1 || slot > CATEGORICAL_SLOTS) return 'var(--chart-other)';
  return `var(--chart-${slot})`;
}

export function percentOfTotal(part: Cents, total: Cents): number {
  if (total <= 0) return 0;
  return Math.round((part * 1000) / total) / 10;
}

const percentFormatter = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

export function formatPercent(value: number): string {
  return `${percentFormatter.format(value)}%`;
}
