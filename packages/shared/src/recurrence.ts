/**
 * Datas de recorrência (RF096, RN026) — funções puras.
 *
 * A série parte de uma data-âncora: a ocorrência N é sempre calculada a partir dela, nunca da
 * anterior. Assim, dia 31 vira 28/02 e volta a ser 31/03 (RN026).
 */
import { addDays, dateWithClampedDay, parseIsoDate, shiftYearMonth } from './dates.js';

export const RECURRENCE_FREQUENCIES = [
  'daily',
  'weekly',
  'biweekly',
  'monthly',
  'bimonthly',
  'quarterly',
  'semiannual',
  'annual',
] as const;
export type RecurrenceFrequency = (typeof RECURRENCE_FREQUENCIES)[number];

export const RECURRENCE_FREQUENCY_LABELS: Record<RecurrenceFrequency, string> = {
  daily: 'Diária',
  weekly: 'Semanal',
  biweekly: 'Quinzenal (a cada 15 dias)',
  monthly: 'Mensal',
  bimonthly: 'Bimestral',
  quarterly: 'Trimestral',
  semiannual: 'Semestral',
  annual: 'Anual',
};

const STEPS: Record<RecurrenceFrequency, { days: number } | { months: number }> = {
  daily: { days: 1 },
  weekly: { days: 7 },
  biweekly: { days: 15 },
  monthly: { months: 1 },
  bimonthly: { months: 2 },
  quarterly: { months: 3 },
  semiannual: { months: 6 },
  annual: { months: 12 },
};

/** Data da ocorrência `index` (0 = a própria âncora). */
export function occurrenceDate(
  anchor: string,
  frequency: RecurrenceFrequency,
  index: number,
): string {
  const step = STEPS[frequency];
  if ('days' in step) return addDays(anchor, step.days * index);
  const parsed = parseIsoDate(anchor);
  if (!parsed) throw new RangeError(`Data inválida: ${anchor}`);
  const { year, month } = shiftYearMonth(parsed, step.months * index);
  return dateWithClampedDay(year, month, parsed.day);
}

export interface RecurrenceSeries {
  anchorDate: string;
  frequency: RecurrenceFrequency;
  /** Posição da próxima ocorrência na série. */
  nextIndex: number;
  /** Quantas já foram lançadas (conta para `maxOccurrences`). */
  launchedCount: number;
  endDate: string | null;
  maxOccurrences: number | null;
}

/**
 * Próximas ocorrências até `until` (inclusive), respeitando o término (RF097).
 * `from` pula as anteriores a essa data sem contá-las (retomada depois de uma pausa).
 */
export function upcomingOccurrences(
  series: RecurrenceSeries,
  until: string,
  from: string | null = null,
): { index: number; date: string }[] {
  const result: { index: number; date: string }[] = [];
  const left =
    series.maxOccurrences === null ? Infinity : series.maxOccurrences - series.launchedCount;
  for (let index = series.nextIndex; result.length < left; index += 1) {
    const date = occurrenceDate(series.anchorDate, series.frequency, index);
    if (date > until || (series.endDate !== null && date > series.endDate)) break;
    if (from !== null && date < from) continue;
    result.push({ index, date });
  }
  return result;
}

/** Próxima ocorrência, ou `null` se a série terminou. */
export function nextOccurrence(
  series: RecurrenceSeries,
  from: string | null = null,
): { index: number; date: string } | null {
  if (series.maxOccurrences !== null && series.launchedCount >= series.maxOccurrences) return null;
  for (let index = series.nextIndex; ; index += 1) {
    const date = occurrenceDate(series.anchorDate, series.frequency, index);
    if (series.endDate !== null && date > series.endDate) return null;
    if (from === null || date >= from) return { index, date };
  }
}
