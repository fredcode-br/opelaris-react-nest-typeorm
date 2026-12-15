import { currentYearMonth, DEFAULT_TIMEZONE, yearMonthKey } from '@opelaris/shared';
import { Bell, CircleAlert, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/cn';
import { useBudgetMonth } from '../api/planning-api';
import { alertingLimits, alertMessage, alertRank } from '../lib/planning-format';
import { useBudgetAlertWatcher } from '../lib/use-budget-alert-watcher';

const useCurrentMonth = () => yearMonthKey(currentYearMonth(DEFAULT_TIMEZONE));

/** Sino do cabeçalho: avisos de limites do mês atual (notificações in-app derivadas — Q-12). */
export function BudgetAlertsBell() {
  const month = useCurrentMonth();
  const budgets = useBudgetMonth(month);
  const [open, setOpen] = useState(false);
  const limits = budgets.data?.month === month ? budgets.data.expenseLimits : undefined;
  useBudgetAlertWatcher(limits);
  const alerts = alertingLimits(limits ?? []).sort(
    (a, b) => alertRank(b.status) - alertRank(a.status),
  );
  const count = alerts.length;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative"
          aria-label={count > 0 ? `Avisos (${count})` : 'Avisos'}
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
          <p className="font-semibold">Avisos do mês</p>
          <p className="text-sm text-muted-foreground">Limites de despesa a partir de 80%.</p>
        </div>
        {count === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-muted-foreground">
            Nenhum aviso. Seus limites estão sob controle.
          </p>
        ) : (
          <ul className="max-h-80 divide-y overflow-y-auto" aria-label="Avisos de limites">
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
