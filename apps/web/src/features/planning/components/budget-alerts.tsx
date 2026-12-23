import { currentYearMonth, DEFAULT_TIMEZONE, formatBRL, yearMonthKey } from '@opelaris/shared';
import { Bell, CalendarClock, CircleAlert, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/cn';
import { useUpcoming } from '@/features/dashboard/api/dashboard-api';
import { dueText, urgentItems } from '@/features/dashboard/lib/dashboard-format';
import { useFinanceForms } from '@/features/finance/components/finance-forms-context';
import { todayIso } from '@/features/finance/lib/finance-format';
import { useBudgetMonth } from '../api/planning-api';
import { alertingLimits, alertMessage, alertRank } from '../lib/planning-format';
import { useBudgetAlertWatcher } from '../lib/use-budget-alert-watcher';

const useCurrentMonth = () => yearMonthKey(currentYearMonth(DEFAULT_TIMEZONE));

/**
 * Sino do cabeçalho: limites do mês atual e contas/faturas atrasadas ou que vencem hoje ou
 * amanhã (Q-24). Avisos derivados dos dados, sem tabela própria (Q-12).
 */
export function BudgetAlertsBell() {
  const month = useCurrentMonth();
  const budgets = useBudgetMonth(month);
  const [open, setOpen] = useState(false);
  const limits = budgets.data?.month === month ? budgets.data.expenseLimits : undefined;
  useBudgetAlertWatcher(limits);
  const alerts = alertingLimits(limits ?? []).sort(
    (a, b) => alertRank(b.status) - alertRank(a.status),
  );
  const forms = useFinanceForms();
  const today = todayIso();
  const upcoming = useUpcoming({ days: 1 });
  const due = urgentItems(upcoming.data?.items ?? [], today);
  const count = alerts.length + due.length;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={count > 0 ? `${count} ${count === 1 ? 'aviso' : 'avisos'}` : 'Avisos'}
        >
          <Bell />
          {count > 0 && (
            <span
              aria-hidden
              className="absolute top-1 right-1 grid min-w-4 place-content-center rounded-full bg-destructive px-1 text-[10px] leading-4 font-semibold text-white"
            >
              {count > 9 ? '9+' : count}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="border-b px-4 py-3">
          <p className="font-semibold">Avisos</p>
          <p className="text-sm text-muted-foreground">
            Vencimentos de hoje e amanhã, atrasos e limites a partir de 80%.
          </p>
        </div>
        {count === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            Nenhum aviso. Contas e limites sob controle.
          </p>
        ) : (
          <ul className="max-h-80 divide-y overflow-y-auto" aria-label="Avisos">
            {due.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    if (item.transactionId)
                      forms.open({ kind: 'transaction-detail', id: item.transactionId });
                    else if (item.invoiceId)
                      forms.open({ kind: 'invoice-detail', id: item.invoiceId });
                  }}
                  className="flex w-full gap-3 px-4 py-3 text-left text-sm outline-none hover:bg-accent focus-visible:bg-accent"
                >
                  <CalendarClock
                    aria-hidden
                    className={cn(
                      'mt-0.5 size-4 shrink-0',
                      item.overdue ? 'text-destructive' : 'text-warning-foreground',
                    )}
                  />
                  <span>
                    <strong>{item.description}</strong>:{' '}
                    {dueText(item.dueDate, today).toLowerCase()}
                    {item.kind === 'income' ? ', a receber ' : ', a pagar '}
                    {formatBRL(item.remainingCents)}.
                  </span>
                </button>
              </li>
            ))}
            {alerts.map((limit) => {
              const Icon = limit.status === 'warning' ? TriangleAlert : CircleAlert;
              return (
                <li key={limit.id} className="flex gap-3 px-4 py-3 text-sm">
                  <Icon
                    aria-hidden
                    className={cn(
                      'mt-0.5 size-4 shrink-0',
                      limit.status === 'warning' ? 'text-warning-foreground' : 'text-destructive',
                    )}
                  />
                  <span>{alertMessage(limit)}</span>
                </li>
              );
            })}
          </ul>
        )}
        <div className="border-t p-2">
          <Button asChild variant="ghost" className="w-full" onClick={() => setOpen(false)}>
            <Link to="/planejamento">Abrir planejamento</Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
