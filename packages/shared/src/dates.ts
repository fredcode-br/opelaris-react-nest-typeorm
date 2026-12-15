/**
 * Utilitários de datas financeiras.
 *
 * Datas financeiras (lançamento, vencimento, fechamento) são datas locais no formato
 * ISO "AAAA-MM-DD", sem horário. Instantes (criação, auditoria) ficam em UTC.
 */

export const DEFAULT_TIMEZONE = 'America/Sao_Paulo';

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Último dia do mês (month de 1 a 12). */
export function lastDayOfMonth(year: number, month: number): number {
  assertMonth(month);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Monta uma data no mês informado usando o dia pedido ou, se ele não existir,
 * o último dia do mês (RN022 e RN026). Ex.: dia 31 em fevereiro de 2027 → 2027-02-28.
 */
export function dateWithClampedDay(year: number, month: number, day: number): string {
  if (!Number.isInteger(day) || day < 1 || day > 31) {
    throw new RangeError('O dia deve estar entre 1 e 31.');
  }
  const safeDay = Math.min(day, lastDayOfMonth(year, month));
  return toIsoDate(year, month, safeDay);
}

export function toIsoDate(year: number, month: number, day: number): string {
  assertMonth(month);
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Valida e decompõe uma data ISO "AAAA-MM-DD". */
export function parseIsoDate(value: string): { year: number; month: number; day: number } | null {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > lastDayOfMonth(year, month)) return null;
  return { year, month, day };
}

/** Data de hoje ("AAAA-MM-DD") no fuso informado. */
export function todayInTimezone(
  timezone: string = DEFAULT_TIMEZONE,
  now: Date = new Date(),
): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

function assertMonth(month: number): void {
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError('O mês deve estar entre 1 e 12.');
  }
}

export interface YearMonth {
  year: number;
  /** 1 a 12 */
  month: number;
}

/** Avança ou volta meses, atravessando anos corretamente. Ex.: dez/2026 + 1 → jan/2027. */
export function shiftYearMonth({ year, month }: YearMonth, delta: number): YearMonth {
  assertMonth(month);
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** Mês atual no fuso informado. */
export function currentYearMonth(
  timezone: string = DEFAULT_TIMEZONE,
  now: Date = new Date(),
): YearMonth {
  const [year, month] = todayInTimezone(timezone, now).split('-').map(Number);
  return { year: year ?? now.getUTCFullYear(), month: month ?? now.getUTCMonth() + 1 };
}

/** Soma (ou subtrai) dias a uma data "AAAA-MM-DD", sem depender de fuso. */
export function addDays(isoDate: string, days: number): string {
  const parsed = parseIsoDate(isoDate);
  if (!parsed) throw new RangeError(`Data inválida: ${isoDate}`);
  const date = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + days));
  return toIsoDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

/** "2026-12" a partir de { year, month }. */
export function yearMonthKey({ year, month }: YearMonth): string {
  assertMonth(month);
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
}

/** { year, month } a partir de "AAAA-MM"; `null` se inválido. */
export function parseYearMonth(value: string): YearMonth | null {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]) };
}

/** Primeiro e último dia de um mês "AAAA-MM" como datas "AAAA-MM-DD". */
export function monthBounds(value: string): { from: string; to: string } {
  const parsed = parseYearMonth(value);
  if (!parsed) throw new RangeError(`Mês inválido: ${value}`);
  return {
    from: toIsoDate(parsed.year, parsed.month, 1),
    to: toIsoDate(parsed.year, parsed.month, lastDayOfMonth(parsed.year, parsed.month)),
  };
}
