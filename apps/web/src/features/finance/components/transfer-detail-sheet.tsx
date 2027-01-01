import type { Transfer } from '@opelaris/shared';
import { ArrowRight, CalendarCheck, Copy, Pencil, Trash2, Undo2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { toast } from 'sonner';
import { ErrorState } from '@/components/feedback/error-state';
import { MoneyValue } from '@/components/money/money-value';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { categoryLabel } from '@/lib/category-label';
import { ApiError } from '@/lib/http';
import {
  useConfirmTransfer,
  useDeleteTransfer,
  useReverseTransfer,
  useTransfer,
} from '../api/finance-api';
import { formatDate, TRANSFER_STATUS_LABELS, todayIso } from '../lib/finance-format';
import { ConfirmDialog } from './confirm-dialog';
import type { FinanceSheet } from './finance-forms-context';
import { HistoryList } from './history-list';
import { SideSheet } from './side-sheet';

const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Não foi possível concluir. Tente novamente.';

/** Detalhe da transferência: confirmar agendada, estornar efetivada, excluir agendada. */
export function TransferDetailSheet({
  id,
  onClose,
  onOpen,
}: {
  id: string;
  onClose: () => void;
  onOpen: (sheet: FinanceSheet) => void;
}) {
  const query = useTransfer(id);
  const confirmTransfer = useConfirmTransfer();
  const reverse = useReverseTransfer();
  const remove = useDeleteTransfer();
  const [dialog, setDialog] = useState<'confirm' | 'reverse' | 'delete' | null>(null);
  const [confirmDate, setConfirmDate] = useState(todayIso());
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const transfer = query.data;

  return (
    <SideSheet title="Transferência" onClose={onClose}>
      {query.isError ? (
        <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : !transfer ? (
        <Skeleton className="h-48 w-full" />
      ) : (
        <div className="space-y-6">
          <Summary transfer={transfer} />
          <div className="flex flex-wrap gap-2">
            {transfer.status === 'scheduled' && (
              <Button onClick={() => setDialog('confirm')}>
                <CalendarCheck aria-hidden />
                Efetivar
              </Button>
            )}
            {transfer.status !== 'reversed' && (
              <Button variant="outline" onClick={() => onOpen({ kind: 'transfer-edit', transfer })}>
                <Pencil aria-hidden />
                Editar
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() =>
                onOpen({
                  kind: 'transfer-form',
                  draft: {
                    fromAccountId: transfer.fromAccount.archived ? null : transfer.fromAccount.id,
                    toAccountId: transfer.toAccount.archived ? null : transfer.toAccount.id,
                    amountCents: transfer.amountCents,
                    description: transfer.description,
                    notes: transfer.notes,
                    feeCents: transfer.fee?.amountCents ?? null,
                    feeCategoryId: transfer.fee?.category.archived
                      ? null
                      : (transfer.fee?.category.id ?? null),
                  },
                })
              }
            >
              <Copy aria-hidden />
              Duplicar
            </Button>
            {transfer.status === 'completed' && (
              <Button variant="outline" onClick={() => setDialog('reverse')}>
                <Undo2 aria-hidden />
                Estornar
              </Button>
            )}
            {transfer.status === 'scheduled' && (
              <Button
                variant="ghost"
                className="text-destructive"
                onClick={() => setDialog('delete')}
              >
                <Trash2 aria-hidden />
                Excluir
              </Button>
            )}
          </div>
          <HistoryList kind="transfers" entityId={transfer.id} />
        </div>
      )}

      <ConfirmDialog
        open={dialog === 'confirm'}
        onOpenChange={(open) => !open && setDialog(null)}
        title="Efetivar transferência?"
        confirmLabel="Efetivar"
        pending={confirmTransfer.isPending}
        description={
          <span className="grid gap-2 text-foreground">
            <span className="text-muted-foreground">
              Os saldos das duas contas mudam na data informada.
            </span>
            <Label htmlFor="confirm-date">Data da transferência</Label>
            <Input
              id="confirm-date"
              type="date"
              max={todayIso()}
              value={confirmDate}
              aria-invalid={Boolean(confirmError)}
              onChange={(event) => setConfirmDate(event.target.value)}
            />
            {confirmError && (
              <span role="alert" className="text-sm font-medium text-destructive">
                {confirmError}
              </span>
            )}
          </span>
        }
        onConfirm={() => {
          setConfirmError(null);
          confirmTransfer.mutate(
            { transferId: id, date: confirmDate },
            {
              onSuccess: () => {
                toast.success('Transferência efetivada.');
                setDialog(null);
              },
              onError: (error) => setConfirmError(errorMessage(error)),
            },
          );
        }}
      />
      <ConfirmDialog
        open={dialog === 'reverse'}
        onOpenChange={(open) => !open && setDialog(null)}
        title="Estornar transferência?"
        description="Os valores voltam às contas de origem e destino. A tarifa, se houver, também é estornada."
        confirmLabel="Estornar"
        destructive
        pending={reverse.isPending}
        onConfirm={() =>
          reverse.mutate(id, {
            onSuccess: () => {
              toast.success('Transferência estornada.');
              setDialog(null);
            },
            onError: (error) => toast.error(errorMessage(error)),
          })
        }
      />
      <ConfirmDialog
        open={dialog === 'delete'}
        onOpenChange={(open) => !open && setDialog(null)}
        title="Excluir transferência agendada?"
        description="Ela ainda não alterou nenhum saldo e será excluída definitivamente."
        confirmLabel="Excluir"
        destructive
        pending={remove.isPending}
        onConfirm={() =>
          remove.mutate(id, {
            onSuccess: () => {
              toast.success('Transferência excluída.');
              onClose();
            },
            onError: (error) => toast.error(errorMessage(error)),
          })
        }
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

function Summary({ transfer }: { transfer: Transfer }) {
  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <p className="text-2xl font-semibold">
          <MoneyValue cents={transfer.amountCents} />
        </p>
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span>{transfer.fromAccount.name}</span>
          <ArrowRight aria-label="para" className="size-4" />
          <span>{transfer.toAccount.name}</span>
          <Badge variant={transfer.status === 'completed' ? 'default' : 'secondary'}>
            {TRANSFER_STATUS_LABELS[transfer.status]}
          </Badge>
        </p>
      </div>
      <dl className="divide-y rounded-xl border px-4">
        <Row label="Descrição">{transfer.description}</Row>
        <Row label="Data">{formatDate(transfer.date)}</Row>
        {transfer.fee && (
          <Row label="Tarifa">
            <MoneyValue cents={transfer.fee.amountCents} /> · {categoryLabel(transfer.fee.category)}
          </Row>
        )}
        {transfer.notes && <Row label="Observações">{transfer.notes}</Row>}
      </dl>
    </div>
  );
}
