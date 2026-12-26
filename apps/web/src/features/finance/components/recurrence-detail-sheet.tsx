import { RECURRENCE_FREQUENCY_LABELS, type RecurrenceDetail } from '@opelaris/shared';
import { CircleStop, Pause, Pencil, Play } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { toast } from 'sonner';
import { CategoryIcon } from '@/components/data/category-icon';
import { ErrorState } from '@/components/feedback/error-state';
import { MoneyValue } from '@/components/money/money-value';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/http';
import { useRecurrence, useRecurrenceAction } from '../api/finance-api';
import { formatDate } from '../lib/finance-format';
import { ConfirmDialog } from './confirm-dialog';
import type { FinanceSheet } from './finance-forms-context';
import { HistoryList } from './history-list';
import { RecurrenceStatusBadge } from './recurrence-status-badge';
import { SideSheet } from './side-sheet';

const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Não foi possível concluir. Tente novamente.';

/** Compra recorrente: dados, compras lançadas (RF101), pausar, retomar e encerrar (RF100). */
export function RecurrenceDetailSheet({
  id,
  onClose,
  onOpen,
}: {
  id: string;
  onClose: () => void;
  onOpen: (sheet: FinanceSheet) => void;
}) {
  const query = useRecurrence(id);
  const action = useRecurrenceAction();
  const [ending, setEnding] = useState(false);
  const recurrence = query.data;

  const run = (name: 'pause' | 'resume' | 'end', message: string) =>
    action.mutate(
      { recurrenceId: id, action: name },
      {
        onSuccess: () => {
          toast.success(message);
          setEnding(false);
        },
        onError: (error) => toast.error(errorMessage(error)),
      },
    );

  return (
    <SideSheet title={recurrence?.description ?? 'Compra recorrente'} onClose={onClose}>
      {query.isError ? (
        <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : !recurrence ? (
        <div className="space-y-3" role="status" aria-label="Carregando recorrência">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : (
        <div className="space-y-6">
          <Summary recurrence={recurrence} />
          {recurrence.status !== 'ended' && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  onClick={() => onOpen({ kind: 'recurrence-edit', recurrence })}
                >
                  <Pencil aria-hidden />
                  Editar próximas
                </Button>
                {recurrence.status === 'active' ? (
                  <Button
                    variant="outline"
                    disabled={action.isPending}
                    onClick={() => run('pause', 'Recorrência pausada.')}
                  >
                    <Pause aria-hidden />
                    Pausar
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    disabled={action.isPending}
                    onClick={() => run('resume', 'Recorrência retomada.')}
                  >
                    <Play aria-hidden />
                    Retomar
                  </Button>
                )}
                <Button variant="outline" onClick={() => setEnding(true)}>
                  <CircleStop aria-hidden />
                  Encerrar
                </Button>
              </div>
              {recurrence.status === 'paused' && (
                <p className="text-xs text-muted-foreground">
                  Ao retomar, as cobranças que cairiam durante a pausa não são lançadas.
                </p>
              )}
            </div>
          )}
          <Launched recurrence={recurrence} onOpen={onOpen} />
          <HistoryList kind="recurrences" entityId={recurrence.id} />
        </div>
      )}
      <ConfirmDialog
        open={ending}
        onOpenChange={setEnding}
        title="Encerrar recorrência?"
        description="Nenhuma cobrança nova será lançada, e não dá para reativar. As compras já lançadas continuam nas faturas."
        confirmLabel="Encerrar"
        destructive
        pending={action.isPending}
        onConfirm={() => run('end', 'Recorrência encerrada.')}
      />
    </SideSheet>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}

function Summary({ recurrence }: { recurrence: RecurrenceDetail }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <CategoryIcon icon={recurrence.category.icon} color={recurrence.category.color} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="text-2xl font-semibold">
            <MoneyValue cents={recurrence.amountCents} tone="expense" />
          </p>
          <RecurrenceStatusBadge status={recurrence.status} />
        </div>
      </div>
      <dl className="divide-y rounded-xl border px-4">
        <Row label="Repete">{RECURRENCE_FREQUENCY_LABELS[recurrence.frequency]}</Row>
        {recurrence.nextDate && (
          <Row label={recurrence.status === 'paused' ? 'Próxima, se retomar' : 'Próxima cobrança'}>
            {formatDate(recurrence.nextDate)}
          </Row>
        )}
        <Row label="Início">{formatDate(recurrence.startDate)}</Row>
        <Row label="Término">
          {recurrence.endDate
            ? formatDate(recurrence.endDate)
            : recurrence.maxOccurrences
              ? `Depois de ${recurrence.maxOccurrences} cobrança(s)`
              : 'Sem data'}
        </Row>
        <Row label="Cartão">{recurrence.card.name}</Row>
        <Row label="Categoria">
          {[recurrence.category.parentName, recurrence.category.name].filter(Boolean).join(' › ')}
        </Row>
        {recurrence.person && <Row label="Quem vai pagar">{recurrence.person.name}</Row>}
        {recurrence.notes && <Row label="Observações">{recurrence.notes}</Row>}
      </dl>
    </div>
  );
}

function Launched({
  recurrence,
  onOpen,
}: {
  recurrence: RecurrenceDetail;
  onOpen: (sheet: FinanceSheet) => void;
}) {
  return (
    <section aria-labelledby="launched-title" className="space-y-2">
      <h3 id="launched-title" className="text-sm font-semibold">
        Compras lançadas ({recurrence.launchedCount})
      </h3>
      {recurrence.purchases.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma ainda.</p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {recurrence.purchases.map((purchase) => (
            <li key={purchase.id} className="flex items-center gap-3 px-4 py-2 text-sm">
              <span className="flex-1">
                {formatDate(purchase.date)}
                {purchase.status === 'canceled' && (
                  <span className="text-muted-foreground"> · cancelada</span>
                )}
              </span>
              <MoneyValue cents={purchase.totalCents} className="font-medium" />
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Ver compra de ${formatDate(purchase.date)}`}
                onClick={() => onOpen({ kind: 'purchase-detail', id: purchase.id })}
              >
                Ver
              </Button>
            </li>
          ))}
        </ul>
      )}
      {recurrence.launchedCount > recurrence.purchases.length && (
        <p className="text-xs text-muted-foreground">
          Mostrando as {recurrence.purchases.length} mais recentes.
        </p>
      )}
    </section>
  );
}
