/**
 * Ciclo de faturas do cartão (RN022, RN023, Q-16) — funções puras, sem fuso nem horário.
 *
 * - A fatura fecha no "dia de fechamento" de cada mês; se o dia não existe no mês, no último
 *   dia (RN022). Uma compra feita NO dia do fechamento já entra na fatura seguinte (RN022).
 * - O vencimento é a primeira data com o "dia de vencimento" estritamente depois do fechamento.
 * - Mudanças de ciclo formam segmentos: cada um vale para os fechamentos posteriores à sua
 *   data `appliesAfter`. Fechamentos anteriores nunca mudam (RN023).
 */
import { addDays, dateWithClampedDay, parseIsoDate } from './dates.js';

export interface CycleSegment {
  closingDay: number;
  dueDay: number;
  /** Vale para fechamentos depois desta data; `null` = desde sempre (primeiro segmento). */
  appliesAfter: string | null;
}

export interface InvoiceDates {
  closingDate: string;
  dueDate: string;
}

function parts(date: string): { year: number; month: number } {
  const parsed = parseIsoDate(date);
  if (!parsed) throw new RangeError(`Data inválida: ${date}`);
  return { year: parsed.year, month: parsed.month };
}

function nextMonth({ year, month }: { year: number; month: number }) {
  return month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
}

/** Primeira data com o dia informado (ajustado ao fim do mês) estritamente depois de `after`. */
export function nextDayOfMonthAfter(day: number, after: string): string {
  let current = parts(after);
  for (;;) {
    const candidate = dateWithClampedDay(current.year, current.month, day);
    if (candidate > after) return candidate;
    current = nextMonth(current);
  }
}

/** Vencimento da fatura que fecha em `closingDate`. */
export function dueDateFor(closingDate: string, dueDay: number): string {
  return nextDayOfMonthAfter(dueDay, closingDate);
}

function sortSegments(segments: readonly CycleSegment[]): CycleSegment[] {
  if (segments.length === 0) throw new RangeError('O cartão precisa de um ciclo.');
  return [...segments].sort((a, b) => {
    if (a.appliesAfter === b.appliesAfter) return 0;
    if (a.appliesAfter === null) return -1;
    if (b.appliesAfter === null) return 1;
    return a.appliesAfter < b.appliesAfter ? -1 : 1;
  });
}

/**
 * Fatura que recebe uma compra feita em `date`: a de menor fechamento estritamente
 * posterior à data, seguindo o segmento de ciclo em vigor.
 */
export function invoiceForDate(segments: readonly CycleSegment[], date: string): InvoiceDates {
  const ordered = sortSegments(segments);
  for (const [index, segment] of ordered.entries()) {
    const upper = ordered[index + 1]?.appliesAfter ?? null;
    if (upper !== null && date >= upper) continue;
    const start =
      segment.appliesAfter !== null && segment.appliesAfter > date ? segment.appliesAfter : date;
    const closingDate = nextDayOfMonthAfter(segment.closingDay, start);
    if (upper === null || closingDate <= upper) {
      return { closingDate, dueDate: dueDateFor(closingDate, segment.dueDay) };
    }
  }
  /* c8 ignore next */
  throw new Error('Ciclo sem segmento final.');
}

/** Fatura seguinte à que fecha em `closingDate`. */
export function nextInvoice(segments: readonly CycleSegment[], closingDate: string): InvoiceDates {
  return invoiceForDate(segments, closingDate);
}

/**
 * Fatura que vence no mesmo mês de `dueDate` (ou a primeira depois, se o mês não tiver uma).
 * Ao corrigir o ciclo, é a mesma fatura com as datas certas.
 */
export function invoiceDueInSameMonth(
  segments: readonly CycleSegment[],
  dueDate: string,
): InvoiceDates {
  const { year, month } = parts(dueDate);
  const first = dateWithClampedDay(year, month, 1);
  // Do fechamento ao vencimento passa no máximo um mês e pouco: três meses antes sempre basta.
  let current = invoiceForDate(segments, addDays(first, -92));
  while (current.dueDate < first) current = nextInvoice(segments, current.closingDate);
  return current;
}

/** Faturas de cada parcela: a 1ª na fatura da data da compra, as demais nas seguintes. */
export function installmentInvoices(
  segments: readonly CycleSegment[],
  purchaseDate: string,
  count: number,
): InvoiceDates[] {
  const result: InvoiceDates[] = [];
  let current = invoiceForDate(segments, purchaseDate);
  for (let index = 0; index < count; index += 1) {
    if (index > 0) current = nextInvoice(segments, current.closingDate);
    result.push(current);
  }
  return result;
}

/**
 * Posição de uma fatura na sequência que começa depois de `after` (1 = primeira).
 * Usada para reposicionar faturas abertas/futuras quando o ciclo muda (Q-16).
 */
export function invoiceOrdinalAfter(
  segments: readonly CycleSegment[],
  after: string,
  closingDate: string,
): number {
  let ordinal = 1;
  let current = invoiceForDate(segments, after);
  while (current.closingDate < closingDate) {
    current = nextInvoice(segments, current.closingDate);
    ordinal += 1;
  }
  return ordinal;
}

/** N-ésima fatura (1 = primeira) depois de `after`. */
export function invoiceAtOrdinalAfter(
  segments: readonly CycleSegment[],
  after: string,
  ordinal: number,
): InvoiceDates {
  let current = invoiceForDate(segments, after);
  for (let index = 1; index < ordinal; index += 1) {
    current = nextInvoice(segments, current.closingDate);
  }
  return current;
}
