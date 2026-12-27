import { Repeat } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useRecurrence } from '../api/finance-api';
import type { FinanceSheet } from './finance-forms-context';

/** Na edição de um lançamento recorrente: o que muda aqui e o caminho para mudar as próximas. */
export function RecurrenceNotice({
  recurrenceId,
  onOpen,
}: {
  recurrenceId: string;
  onOpen: (sheet: FinanceSheet) => void;
}) {
  const { data: recurrence } = useRecurrence(recurrenceId);
  const editable = recurrence && recurrence.status !== 'ended' && recurrence.nextDate !== null;
  return (
    <div className="grid justify-items-start gap-2 rounded-lg border p-3 text-sm sm:col-span-2">
      <p>
        Este lançamento se repete. Aqui você muda só ele
        {editable &&
          '; para mudar os próximos ou quantos meses já ficam lançados, edite a recorrência'}
        .
      </p>
      {editable && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onOpen({ kind: 'recurrence-edit', recurrence })}
        >
          <Repeat aria-hidden />
          Editar as próximas
        </Button>
      )}
    </div>
  );
}
