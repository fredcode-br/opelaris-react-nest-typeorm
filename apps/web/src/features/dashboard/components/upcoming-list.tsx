import { UPCOMING_DEFAULT_DAYS, UPCOMING_MAX_DAYS, type UpcomingItem } from '@opelaris/shared';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarCheck,
  CreditCard,
  TriangleAlert,
} from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { MoneyValue } from '@/components/money/money-value';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useFinanceForms } from '@/features/finance/components/finance-forms-context';
import { todayIso } from '@/features/finance/lib/finance-format';
import { cn } from '@/lib/cn';
import { useUpcoming } from '../api/dashboard-api';
import { dueText, shortDate } from '../lib/dashboard-format';

const KIND = {
  expense: { icon: ArrowUpRight, label: 'Despesa', tone: 'expense' as const },
  income: { icon: ArrowDownLeft, label: 'Receita', tone: 'income' as const },
  invoice: { icon: CreditCard, label: 'Fatura', tone: 'expense' as const },
};

/** Próximos vencimentos (RF057, Q-24): atrasados + 7 dias; "ver todos" até 30 dias. */
export function UpcomingList({ accountId }: { accountId?: string }) {
  const [all, setAll] = useState(false);
  const days = all ? UPCOMING_MAX_DAYS : UPCOMING_DEFAULT_DAYS;
  const upcoming = useUpcoming({ days, ...(accountId ? { accountId } : {}) });
  const forms = useFinanceForms();
  const today = todayIso();

  const open = (item: UpcomingItem) => {
    if (item.transactionId) forms.open({ kind: 'transaction-detail', id: item.transactionId });
    else if (item.invoiceId) forms.open({ kind: 'invoice-detail', id: item.invoiceId });
  };

  const items = upcoming.data?.items ?? [];
  return (
    <section aria-labelledby="upcoming-title" className="rounded-xl border bg-card p-5 shadow-xs">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="upcoming-title" className="font-semibold">
            Próximos vencimentos
          </h2>
          <p className="text-sm text-muted-foreground">
            Atrasados e os próximos {days} dias, com o valor que falta.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => setAll(!all)} aria-pressed={all}>
          {all ? `Só ${UPCOMING_DEFAULT_DAYS} dias` : `Ver todos (${UPCOMING_MAX_DAYS} dias)`}
        </Button>
      </div>
      {upcoming.isError ? (
        <ErrorState
          message="Não foi possível carregar os vencimentos."
          onRetry={() => void upcoming.refetch()}
          isRetrying={upcoming.isFetching}
        />
      ) : !upcoming.data ? (
        <div className="space-y-2" role="status" aria-label="Carregando vencimentos">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-12 w-full" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title="Nada vencendo"
          description={`Nenhuma conta ou fatura atrasada ou com vencimento nos próximos ${days} dias.`}
        />
      ) : (
        <ul className="divide-y" aria-label="Vencimentos">
          {items.map((item) => {
            const kind = KIND[item.kind];
            const Icon = item.overdue ? TriangleAlert : kind.icon;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => open(item)}
                  className="flex w-full items-center gap-3 rounded-md px-1 py-2.5 text-left outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/70"
                >
                  <span
                    className={cn(
                      'grid size-9 shrink-0 place-items-center rounded-lg',
                      item.overdue
                        ? 'bg-destructive/10 text-destructive'
                        : 'bg-accent text-primary',
                    )}
                  >
                    <Icon aria-hidden className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{item.description}</span>
                    <span
                      className={cn(
                        'block truncate text-sm',
                        item.overdue ? 'font-medium text-destructive' : 'text-muted-foreground',
                      )}
                    >
                      {dueText(item.dueDate, today)} · {shortDate(item.dueDate)} · {kind.label}
                      {' · '}
                      {item.sourceName}
                    </span>
                  </span>
                  <MoneyValue
                    cents={item.kind === 'income' ? item.remainingCents : -item.remainingCents}
                    tone={kind.tone}
                    className="font-medium"
                  />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
