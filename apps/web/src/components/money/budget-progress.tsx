import {
  type Cents,
  type ExpenseLimitStatus,
  formatBRL,
  type IncomeGoalStatus,
} from '@opelaris/shared';
import { cn } from '@/lib/cn';

type BudgetProgressProps = {
  label: string;
  plannedCents: Cents;
  /** Realizado: gasto efetivo (limite) ou recebido (meta). */
  actualCents: Cents;
  /** Comprometido (limite) ou previsto (meta): pendente que ainda deve acontecer no mês. */
  expectedCents?: Cents;
  /**
   * Calculado pela API. Limite: disponível (positivo) ou excedido (negativo).
   * Meta: quanto falta (positivo) ou quanto superou (negativo).
   */
  balanceCents: Cents;
  /** Percentual realizado calculado pela API (parte inteira); sem ele, calcula localmente. */
  percent?: number;
  className?: string;
} & (
  | { kind: 'expense_limit'; status: ExpenseLimitStatus }
  | { kind: 'income_goal'; status: IncomeGoalStatus }
);

const STATUS_TEXT: Record<ExpenseLimitStatus | IncomeGoalStatus, string> = {
  within: 'Dentro do limite',
  warning: 'Atenção: 80% do limite',
  reached: 'Limite atingido',
  exceeded: 'Limite excedido',
  in_progress: 'Em andamento',
  achieved: 'Meta atingida',
};

function percentOf(part: Cents, whole: Cents): number {
  if (whole <= 0) return 0;
  return Math.round((part * 100) / whole);
}

/**
 * Barra de progresso de limite de despesa ou meta de receita (RF106, RF111, RF134).
 * A situação (status) vem calculada da API; o componente só a apresenta.
 */
export function BudgetProgress(props: BudgetProgressProps) {
  const {
    label,
    plannedCents,
    actualCents,
    expectedCents = 0,
    balanceCents,
    percent,
    kind,
    status,
    className,
  } = props;
  const actualPercent = percent ?? percentOf(actualCents, plannedCents);
  const expectedPercent = percentOf(expectedCents, plannedCents);
  const actualWidth = Math.min(actualPercent, 100);
  const expectedWidth = Math.min(expectedPercent, 100 - actualWidth);

  const isExpense = kind === 'expense_limit';
  const tone =
    status === 'exceeded' || status === 'reached'
      ? 'bg-destructive'
      : status === 'warning'
        ? 'bg-warning'
        : 'bg-brand';

  const summary = isExpense
    ? balanceCents >= 0
      ? `Disponível: ${formatBRL(balanceCents)}`
      : `Excedido em ${formatBRL(-balanceCents)}`
    : balanceCents > 0
      ? `Faltam ${formatBRL(balanceCents)}`
      : balanceCents === 0
        ? 'Meta cumprida'
        : `Superou em ${formatBRL(-balanceCents)}`;

  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="max-w-full truncate font-medium">{label}</span>
        <span className="text-sm whitespace-nowrap text-muted-foreground tabular-nums">
          {formatBRL(actualCents)} de {formatBRL(plannedCents)}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label={`${label}: ${actualPercent}% ${isExpense ? 'do limite usado' : 'da meta recebido'}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(actualPercent, 100)}
        aria-valuetext={`${actualPercent}%`}
        className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
      >
        <div
          className={cn('h-full transition-[width] duration-300', tone)}
          style={{ width: `${actualWidth}%` }}
        />
        {expectedWidth > 0 && (
          <div
            className={cn('h-full opacity-40', tone)}
            style={{
              width: `${expectedWidth}%`,
              backgroundImage:
                'repeating-linear-gradient(135deg, transparent 0 3px, rgb(255 255 255 / 0.55) 3px 6px)',
            }}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
        <span
          className={cn(
            'font-medium',
            (status === 'exceeded' || status === 'reached') && 'text-destructive',
            status === 'warning' && 'text-warning-foreground',
            status === 'achieved' && 'text-success-foreground',
          )}
        >
          {STATUS_TEXT[status]} · {actualPercent}%
        </span>
        <span className="text-muted-foreground tabular-nums">
          {expectedCents > 0 && (
            <>
              {isExpense ? 'Comprometido' : 'Previsto'}: {formatBRL(expectedCents)} ·{' '}
            </>
          )}
          {summary}
        </span>
      </div>
    </div>
  );
}
