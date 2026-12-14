import {
  DEFAULT_TIMEZONE,
  type InstallmentStatus,
  type InvoiceSummary,
  todayInTimezone,
  type Transaction,
  type TransferStatus,
} from '@opelaris/shared';
import type { DisplayStatus } from '@/components/feedback/status-badge';

/** Hoje no fuso do produto ("AAAA-MM-DD"). */
export const todayIso = () => todayInTimezone(DEFAULT_TIMEZONE);

/** "2026-12-14" → "14/12/2026". */
export function formatDate(iso: string): string {
  const [year, month, day] = iso.split('-');
  return `${day}/${month}/${year}`;
}

const dateTimeFormatter = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: DEFAULT_TIMEZONE,
});

export const formatDateTime = (iso: string) => dateTimeFormatter.format(new Date(iso));

/** Situação exibida: o atraso e o pagamento parcial vêm dos campos calculados pela API. */
export function transactionStatus(
  transaction: Pick<Transaction, 'status' | 'overdue' | 'settledCents'>,
): DisplayStatus {
  if (transaction.status !== 'pending') return transaction.status;
  if (transaction.overdue) return 'overdue';
  return transaction.settledCents > 0 ? 'partial' : 'pending';
}

/** Primeiro e último dia de um mês. */
export function monthRange(year: number, month: number): { from: string; to: string } {
  const pad = (value: number) => String(value).padStart(2, '0');
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { from: `${year}-${pad(month)}-01`, to: `${year}-${pad(month)}-${pad(last)}` };
}

/** Situação da fatura (RF075); "Vencida" é condição calculada (L-15). */
export function invoiceStatus(invoice: Pick<InvoiceSummary, 'status' | 'overdue'>): DisplayStatus {
  if (invoice.overdue) return 'invoiceOverdue';
  switch (invoice.status) {
    case 'open':
      return 'open';
    case 'closed':
      return 'closed';
    case 'partial':
      return 'invoicePartial';
    case 'paid':
      return 'invoicePaid';
  }
}

export const INSTALLMENT_STATUS_LABELS: Record<InstallmentStatus, string> = {
  paid_outside: 'Paga fora do Opelaris',
  paid: 'Paga',
  billed: 'Faturada',
  open: 'Na fatura atual',
  future: 'Futura',
};

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** Nome curto da fatura pelo vencimento: "jan/2027". */
export function invoiceLabel(dueDate: string): string {
  const [year, month] = dueDate.split('-');
  return `${MONTHS[Number(month) - 1] ?? month}/${year}`;
}

export const TRANSFER_STATUS_LABELS: Record<TransferStatus, string> = {
  scheduled: 'Agendada',
  completed: 'Efetivada',
  reversed: 'Estornada',
};
