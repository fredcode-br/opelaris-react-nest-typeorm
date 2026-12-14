import {
  Ban,
  CircleCheck,
  CircleDashed,
  CircleDot,
  Clock,
  type LucideIcon,
  TriangleAlert,
} from 'lucide-react';
import { cn } from '@/lib/cn';

/** Situações exibidas na interface. O cálculo de cada uma é feito pela API. */
export type DisplayStatus =
  | 'pending'
  | 'partial'
  | 'paid'
  | 'received'
  | 'overdue'
  | 'canceled'
  | 'open'
  | 'closed'
  | 'invoicePaid'
  | 'invoicePartial'
  | 'invoiceOverdue';

const STATUS: Record<DisplayStatus, { label: string; icon: LucideIcon; className: string }> = {
  pending: {
    label: 'Pendente',
    icon: Clock,
    className: 'bg-secondary text-secondary-foreground',
  },
  partial: {
    label: 'Parcial',
    icon: CircleDot,
    className: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300',
  },
  paid: {
    label: 'Pago',
    icon: CircleCheck,
    className: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300',
  },
  received: {
    label: 'Recebido',
    icon: CircleCheck,
    className: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300',
  },
  overdue: {
    label: 'Atrasado',
    icon: TriangleAlert,
    className: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
  },
  canceled: {
    label: 'Cancelado',
    icon: Ban,
    className: 'bg-muted text-muted-foreground line-through decoration-1',
  },
  open: {
    label: 'Aberta',
    icon: CircleDashed,
    className: 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-300',
  },
  closed: {
    label: 'Fechada',
    icon: CircleDot,
    className: 'bg-secondary text-secondary-foreground',
  },
  invoicePaid: {
    label: 'Paga',
    icon: CircleCheck,
    className: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300',
  },
  invoicePartial: {
    label: 'Parcialmente paga',
    icon: CircleDot,
    className: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300',
  },
  invoiceOverdue: {
    label: 'Vencida',
    icon: TriangleAlert,
    className: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
  },
};

/**
 * Pares fixos de fundo/texto por tema (contraste ≥ 4,5:1 verificado pelo axe nos dois temas).
 */
/** Etiqueta de situação com ícone + texto (cor nunca é o único indicador). */
export function StatusBadge({ status, className }: { status: DisplayStatus; className?: string }) {
  const { label, icon: Icon, className: tone } = STATUS[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        tone,
        className,
      )}
    >
      <Icon aria-hidden className="size-3.5" />
      {label}
    </span>
  );
}
