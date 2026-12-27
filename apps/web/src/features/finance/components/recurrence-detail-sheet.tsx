import {
  RECURRENCE_FREQUENCY_LABELS,
  type RecurrenceDetail,
  type TransactionStatus,
} from '@opelaris/shared';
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

/** A API devolve no máximo este tanto de lançamentos. */
const MAX_LISTED = 24;

const TRANSACTION_STATES: Record<TransactionStatus, string> = {
  pending: 'pendente',
  paid: 'paga',
  received: 'recebida',
  canceled: 'cancelada',
};

const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Não foi possível concluir. Tente novamente.';

/** Recorrência: dados, o que ela lançou (RF101), pausar, retomar e encerrar (RF100). */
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
    <SideSheet title={recurrence?.description ?? 'Recorrência'} onClose={onClose}>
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
                {recurrence.nextDate !== null && (
                  <Button
                    variant="outline"
                    onClick={() => onOpen({ kind: 'recurrence-edit', recurrence })}
                  >
                    <Pencil aria-hidden />
                    Editar próximas
                  </Button>
                )}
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
                  Ao retomar, os próximos voltam a ser lançados; o que cairia durante a pausa, não.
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
        description={
          recurrence?.account
            ? 'Nada novo será lançado, e não dá para reativar. Os próximos lançamentos em aberto saem das movimentações. Ficam os que já venceram e os que você pagou ou mudou.'
            : 'Nenhuma cobrança nova será lançada, e não dá para reativar. As compras já lançadas continuam nas faturas.'
        }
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
            <MoneyValue cents={recurrence.amountCents} tone={recurrence.type} />
          </p>
          <RecurrenceStatusBadge status={recurrence.status} />
        </div>
      </div>
      <dl className="divide-y rounded-xl border px-4">
        <Row label="Repete">{RECURRENCE_FREQUENCY_LABELS[recurrence.frequency]}</Row>
        {recurrence.nextDate && (
          <Row label={recurrence.status === 'paused' ? 'Próxima, se retomar' : 'Próxima'}>
            {formatDate(recurrence.nextDate)}
          </Row>
        )}
        <Row label="Início">{formatDate(recurrence.startDate)}</Row>
        <Row label="Término">
          {recurrence.endDate
            ? formatDate(recurrence.endDate)
            : recurrence.maxOccurrences
              ? `Depois de ${recurrence.maxOccurrences} ${recurrence.card ? 'cobrança(s)' : 'vez(es)'}`
              : 'Sem data'}
        </Row>
        {recurrence.card && <Row label="Cartão">{recurrence.card.name}</Row>}
        {recurrence.account && <Row label="Conta">{recurrence.account.name}</Row>}
        {recurrence.account && <Row label="Meses à frente">{recurrence.monthsAhead}</Row>}
        <Row label="Categoria">
          {[recurrence.category.parentName, recurrence.category.name].filter(Boolean).join(' › ')}
        </Row>
        {recurrence.person && <Row label="Responsável">{recurrence.person.name}</Row>}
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
  const onAccount = recurrence.account !== null;
  const items = onAccount
    ? recurrence.transactions.map(({ id, dueDate, amountCents, status }) => ({
        id,
        date: dueDate,
        cents: amountCents,
        state: TRANSACTION_STATES[status],
      }))
    : recurrence.purchases.map(({ id, date, totalCents, status }) => ({
        id,
        date,
        cents: totalCents,
        state: status === 'canceled' ? 'cancelada' : null,
      }));
  return (
    <section aria-labelledby="launched-title" className="space-y-2">
      <h3 id="launched-title" className="text-sm font-semibold">
        {onAccount ? 'Lançamentos' : 'Compras lançadas'} ({recurrence.launchedCount})
      </h3>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma ainda.</p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-3 px-4 py-2 text-sm">
              <span className="flex-1">
                {formatDate(item.date)}
                {item.state && <span className="text-muted-foreground"> · {item.state}</span>}
              </span>
              <MoneyValue cents={item.cents} className="font-medium" />
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Ver ${onAccount ? 'lançamento' : 'compra'} de ${formatDate(item.date)}`}
                onClick={() =>
                  onOpen({
                    kind: onAccount ? 'transaction-detail' : 'purchase-detail',
                    id: item.id,
                  })
                }
              >
                Ver
              </Button>
            </li>
          ))}
        </ul>
      )}
      {items.length >= MAX_LISTED && recurrence.launchedCount > items.length && (
        <p className="text-xs text-muted-foreground">
          {onAccount
            ? `Mostrando os ${items.length} mais próximos de hoje.`
            : `Mostrando as ${items.length} mais recentes.`}
        </p>
      )}
    </section>
  );
}
