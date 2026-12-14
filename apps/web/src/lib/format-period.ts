import type { YearMonth } from '@opelaris/shared';

const monthLongFormatter = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const monthShortFormatter = new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' });

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "Dezembro de 2026" */
export function formatYearMonth({ year, month }: YearMonth): string {
  return capitalize(monthLongFormatter.format(Date.UTC(year, month - 1, 1)));
}

export function shortMonthLabel(month: number): string {
  return capitalize(monthShortFormatter.format(Date.UTC(2026, month - 1, 1)).replace('.', ''));
}
