import type { Account } from '@opelaris/shared';
import { useState } from 'react';
import { toast } from 'sonner';
import { ErrorState } from '@/components/feedback/error-state';
import { MoneyValue } from '@/components/money/money-value';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/http';
import {
  type PiggyBankMove,
  useClosePiggyBank,
  useDeletePiggyBank,
  usePiggyBank,
} from '../api/finance-api';
import { formatDate } from '../lib/finance-format';
import { ConfirmDialog } from './confirm-dialog';
import { HistoryList } from './history-list';
import { PiggyBankFormDialog } from './piggy-bank-form-dialog';
import { PiggyBankMoveDialog } from './piggy-bank-move-dialog';
import { PiggyBankProgress } from './piggy-bank-progress';
import { SideSheet } from './side-sheet';

const showError = (error: unknown) =>
  toast.error(error instanceof ApiError ? error.message : 'Não foi possível concluir.');

/** Cofrinho com movimentações, histórico e ações. */
export function PiggyBankDetailSheet({
  account,
  piggyBankId,
  onClose,
}: {
  account: Account;
  piggyBankId: string;
  onClose: () => void;
}) {
  const query = usePiggyBank(piggyBankId);
  const close = useClosePiggyBank();
  const remove = useDeletePiggyBank();
  const [dialog, setDialog] = useState<PiggyBankMove | 'edit' | 'close' | 'delete' | null>(null);
  const bank = query.data;
  const closeDialog = () => setDialog(null);

  return (
    <SideSheet
      title={bank?.name ?? 'Cofrinho'}
      description={bank?.closed ? `Encerrado · ${account.name}` : account.name}
      onClose={onClose}
      footer={
        bank &&
        (bank.closed ? (
          !account.archived && (
            <Button
              variant="outline"
              disabled={close.isPending}
              onClick={() =>
                close.mutate(
                  { piggyBankId, closed: false },
                  { onSuccess: () => toast.success('Cofrinho reaberto.'), onError: showError },
                )
              }
            >
              Reabrir
            </Button>
          )
        ) : (
          <>
            <Button
              variant="ghost"
              className="text-destructive"
              onClick={() => setDialog(bank.hasEntries ? 'close' : 'delete')}
            >
              {bank.hasEntries ? 'Encerrar' : 'Excluir'}
            </Button>
            <Button variant="outline" onClick={() => setDialog('edit')}>
              Editar
            </Button>
            {bank.savedCents > 0 && (
              <Button variant="outline" onClick={() => setDialog('withdraw')}>
                Resgatar
              </Button>
            )}
            {!account.archived && <Button onClick={() => setDialog('deposit')}>Guardar</Button>}
          </>
        ))
      }
    >
      {query.isError ? (
        <ErrorState
          message={query.error instanceof ApiError ? query.error.message : 'Tente novamente.'}
          onRetry={() => void query.refetch()}
        />
      ) : !bank ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <div className="space-y-6">
          <div className="space-y-3">
            <div>
              <p className="text-sm text-muted-foreground">Guardado</p>
              <MoneyValue cents={bank.savedCents} className="text-2xl font-semibold" />
            </div>
            <PiggyBankProgress piggyBank={bank} />
          </div>
          <section aria-labelledby="piggy-bank-entries" className="space-y-2">
            <h3 id="piggy-bank-entries" className="text-sm font-semibold">
              Movimentações
            </h3>
            {bank.entries.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nada guardado ainda.</p>
            ) : (
              <ul className="divide-y rounded-lg border">
                {bank.entries.map((entry) => (
                  <li key={entry.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span className="text-sm">
                      {entry.amountCents > 0 ? 'Guardado' : 'Resgatado'}
                      <span className="block text-xs text-muted-foreground">
                        {formatDate(entry.date)}
                      </span>
                    </span>
                    <MoneyValue cents={entry.amountCents} tone="auto" />
                  </li>
                ))}
              </ul>
            )}
          </section>
          <HistoryList kind="piggy-banks" entityId={bank.id} />
        </div>
      )}

      {bank && (dialog === 'deposit' || dialog === 'withdraw') && (
        <PiggyBankMoveDialog
          account={account}
          piggyBank={bank}
          move={dialog}
          onClose={closeDialog}
        />
      )}
      {bank && dialog === 'edit' && (
        <PiggyBankFormDialog account={account} piggyBank={bank} onClose={closeDialog} />
      )}
      <ConfirmDialog
        open={dialog === 'close'}
        onOpenChange={(open) => !open && closeDialog()}
        title="Encerrar cofrinho?"
        description={
          bank && bank.savedCents > 0 ? (
            <>
              <MoneyValue cents={bank.savedCents} /> voltam a ficar disponíveis na conta{' '}
              {account.name}. O histórico é mantido.
            </>
          ) : (
            'O histórico é mantido e você pode reabrir depois.'
          )
        }
        confirmLabel="Encerrar"
        pending={close.isPending}
        onConfirm={() =>
          close.mutate(
            { piggyBankId, closed: true },
            {
              onSuccess: () => {
                toast.success('Cofrinho encerrado.');
                onClose();
              },
              onError: showError,
            },
          )
        }
      />
      <ConfirmDialog
        open={dialog === 'delete'}
        onOpenChange={(open) => !open && closeDialog()}
        title="Excluir cofrinho?"
        description={`O cofrinho "${bank?.name ?? ''}" nunca foi usado e será excluído.`}
        confirmLabel="Excluir"
        destructive
        pending={remove.isPending}
        onConfirm={() =>
          remove.mutate(piggyBankId, {
            onSuccess: () => {
              toast.success('Cofrinho excluído.');
              onClose();
            },
            onError: showError,
          })
        }
      />
    </SideSheet>
  );
}
