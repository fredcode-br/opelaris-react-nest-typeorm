import type { ExpenseLimit } from '@opelaris/shared';
import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { alertMessage, alertRank } from './planning-format';

/**
 * Mostra um aviso quando um limite do mês atual passa de faixa (80%, 100%, excedido)
 * depois de um lançamento. No carregamento inicial não avisa (o sino já mostra a situação).
 */
export function useBudgetAlertWatcher(limits: ExpenseLimit[] | undefined) {
  const previous = useRef<Map<string, number> | null>(null);
  useEffect(() => {
    if (!limits) return;
    const next = new Map(limits.map((limit) => [limit.id, alertRank(limit.status)]));
    const before = previous.current;
    if (before) {
      for (const limit of limits) {
        const was = before.get(limit.id);
        const now = next.get(limit.id) ?? 0;
        if (was !== undefined && now > was) {
          const show = limit.status === 'warning' ? toast.warning : toast.error;
          show(alertMessage(limit), {
            description: 'É só um aviso: nenhuma despesa é bloqueada.',
          });
        }
      }
    }
    previous.current = next;
  }, [limits]);
}
