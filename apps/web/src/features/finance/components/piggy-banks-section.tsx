import type { Account, PiggyBank } from '@opelaris/shared';
import { Plus, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { CategoryIcon } from '@/components/data/category-icon';
import { ErrorState } from '@/components/feedback/error-state';
import { MoneyValue } from '@/components/money/money-value';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/http';
import { type PiggyBankMove, usePiggyBanks } from '../api/finance-api';
import { PiggyBankDetailSheet } from './piggy-bank-detail-sheet';
import { PiggyBankFormDialog } from './piggy-bank-form-dialog';
import { PiggyBankMoveDialog } from './piggy-bank-move-dialog';
import { PiggyBankProgress } from './piggy-bank-progress';

type Panel =
  | { kind: 'create' }
  | { kind: 'detail'; id: string }
  | { kind: PiggyBankMove; piggyBank: PiggyBank }
  | null;

/** Cofrinhos de uma conta (Q-30): dinheiro separado sem sair do saldo. */
export function PiggyBanksSection({ account }: { account: Account }) {
  const piggyBanks = usePiggyBanks(account.id);
  const [panel, setPanel] = useState<Panel>(null);
  const [showClosed, setShowClosed] = useState(false);
  const closePanel = () => setPanel(null);

  const items = piggyBanks.data ?? [];
  const open = items.filter((item) => !item.closed);
  const closed = items.filter((item) => item.closed);
  // Conta arquivada sem cofrinhos: nada a mostrar nem a criar.
  if (account.archived && items.length === 0) return null;

  return (
    <section aria-labelledby="piggy-banks" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="piggy-banks" className="text-lg font-semibold">
          Cofrinhos
        </h2>
        {!account.archived && (
          <Button variant="outline" size="sm" onClick={() => setPanel({ kind: 'create' })}>
            <Plus aria-hidden />
            Novo cofrinho
          </Button>
        )}
      </div>

      {account.savedCents > 0 && account.availableCents < 0 && (
        <p className="flex items-start gap-2 rounded-lg border bg-card p-3 text-sm">
          <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-destructive" />
          <span>
            O saldo da conta não cobre os cofrinhos: faltam{' '}
            <MoneyValue cents={-account.availableCents} className="font-medium" />. Resgate parte do
            valor guardado para acertar.
          </span>
        </p>
      )}

      {piggyBanks.isError ? (
        <ErrorState
          message={
            piggyBanks.error instanceof ApiError ? piggyBanks.error.message : 'Tente novamente.'
          }
          onRetry={() => void piggyBanks.refetch()}
        />
      ) : piggyBanks.isLoading ? (
        <Skeleton className="h-28 w-full" />
      ) : open.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Separe parte do saldo para um objetivo, como uma viagem ou uma reserva de emergência.
        </p>
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2 xl:grid-cols-3">
          {open.map((item) => (
            <li key={item.id} className="flex flex-col gap-3 rounded-xl border bg-card p-4">
              <button
                type="button"
                onClick={() => setPanel({ kind: 'detail', id: item.id })}
                className="flex items-center gap-3 rounded-md text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/70"
              >
                <CategoryIcon icon={item.icon} color={item.color} size="lg" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{item.name}</span>
                  <MoneyValue cents={item.savedCents} className="text-lg font-semibold" />
                </span>
              </button>
              <PiggyBankProgress piggyBank={item} />
              <div className="mt-auto flex gap-2">
                {!account.archived && (
                  <Button
                    size="sm"
                    className="flex-1"
                    aria-label={`Guardar em ${item.name}`}
                    onClick={() => setPanel({ kind: 'deposit', piggyBank: item })}
                  >
                    Guardar
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  aria-label={`Resgatar de ${item.name}`}
                  disabled={item.savedCents === 0}
                  onClick={() => setPanel({ kind: 'withdraw', piggyBank: item })}
                >
                  Resgatar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {closed.length > 0 && (
        <div className="space-y-2">
          <Button
            variant="ghost"
            size="sm"
            className="-ml-2"
            aria-expanded={showClosed}
            onClick={() => setShowClosed((value) => !value)}
          >
            {showClosed ? 'Ocultar encerrados' : `Ver encerrados (${closed.length})`}
          </Button>
          {showClosed && (
            <ul className="flex flex-wrap gap-2">
              {closed.map((item) => (
                <li key={item.id} className="max-w-full">
                  <Button
                    variant="outline"
                    size="sm"
                    className="max-w-full"
                    onClick={() => setPanel({ kind: 'detail', id: item.id })}
                  >
                    <span className="truncate">{item.name}</span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {panel?.kind === 'create' && <PiggyBankFormDialog account={account} onClose={closePanel} />}
      {panel?.kind === 'detail' && (
        <PiggyBankDetailSheet account={account} piggyBankId={panel.id} onClose={closePanel} />
      )}
      {(panel?.kind === 'deposit' || panel?.kind === 'withdraw') && (
        <PiggyBankMoveDialog
          account={account}
          piggyBank={panel.piggyBank}
          move={panel.kind}
          onClose={closePanel}
        />
      )}
    </section>
  );
}
