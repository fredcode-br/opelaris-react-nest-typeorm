import type { Cents } from '@opelaris/shared';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { MoneyValue } from '@/components/money/money-value';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';

interface KpiCardProps {
  label: string;
  valueCents?: Cents;
  tone?: 'neutral' | 'income' | 'expense' | 'auto';
  icon?: LucideIcon;
  /** Linha de apoio: comparação, previsto, quantidade. */
  hint?: ReactNode;
  /** Destino ao clicar (detalhamento dos lançamentos que compõem o valor — RF060). */
  to?: string;
  /** Alternativa a `to`: abre um detalhamento na própria tela. */
  onClick?: () => void;
  isLoading?: boolean;
  className?: string;
}

/** Indicador financeiro principal (saldo, receitas, despesas, resultado...). */
export function KpiCard({
  label,
  valueCents,
  tone = 'neutral',
  icon: Icon,
  hint,
  to,
  onClick,
  isLoading,
  className,
}: KpiCardProps) {
  const content = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-muted-foreground">{label}</span>
        {Icon && (
          <span className="grid size-8 place-items-center rounded-lg bg-accent text-primary">
            <Icon aria-hidden className="size-4" />
          </span>
        )}
      </div>
      {isLoading || valueCents === undefined ? (
        <div
          className="space-y-2"
          role="status"
          aria-busy="true"
          aria-label={`Carregando ${label}`}
        >
          <Skeleton className="h-8 w-36" />
          <Skeleton className="h-4 w-24" />
        </div>
      ) : (
        <div className="@container space-y-1">
          <MoneyValue
            cents={valueCents}
            tone={tone}
            className="block text-lg font-semibold tracking-tight wrap-anywhere @[8rem]:text-xl @[10rem]:text-2xl"
          />
          {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
        </div>
      )}
    </>
  );

  const base =
    'flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-5 text-card-foreground shadow-xs';
  const interactive =
    'transition-[box-shadow,border-color] outline-none hover:border-primary/40 hover:shadow-sm focus-visible:ring-[3px] focus-visible:ring-ring/70';
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={cn(base, 'text-left', interactive, className)}
      >
        {content}
      </button>
    );
  }
  if (to) {
    return (
      <Link
        to={to}
        className={cn(
          base,
          'transition-[box-shadow,border-color] outline-none hover:border-primary/40 hover:shadow-sm focus-visible:ring-[3px] focus-visible:ring-ring/70',
          className,
        )}
      >
        {content}
      </Link>
    );
  }
  return <div className={cn(base, className)}>{content}</div>;
}
