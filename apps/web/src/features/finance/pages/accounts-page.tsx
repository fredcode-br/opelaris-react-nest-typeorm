import { ACCOUNT_TYPE_LABELS, type Account } from '@opelaris/shared';
import {
  Archive,
  ArchiveRestore,
  EllipsisVertical,
  Landmark,
  Pencil,
  PiggyBank,
  Plus,
  ReceiptText,
  Scale,
  Tags,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { CategoryIcon } from '@/components/data/category-icon';
import { KpiCard } from '@/components/data/kpi-card';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { PageHeader } from '@/components/layout/page-header';
import { MoneyValue } from '@/components/money/money-value';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { ApiError } from '@/lib/http';
import { useAccounts, useArchiveAccount, useDeleteAccount } from '../api/finance-api';
import { AccountFormDialog } from '../components/account-form-dialog';
import { AdjustmentDialog } from '../components/adjustment-dialog';
import { ConfirmDialog } from '../components/confirm-dialog';

type Dialog = { kind: 'create' } | { kind: 'edit' | 'adjust' | 'delete'; account: Account } | null;

/** Contas e saldos (LR002): saldo sempre calculado pela API a partir do ledger. */
export default function AccountsPage() {
  useDocumentTitle('Contas');
  const accounts = useAccounts();
  const archive = useArchiveAccount();
  const remove = useDeleteAccount();
  const [dialog, setDialog] = useState<Dialog>(null);

  const items = accounts.data?.items ?? [];
  const active = items.filter((item) => !item.archived);
  const archived = items.filter((item) => item.archived);

  const toggleArchive = (account: Account) =>
    archive.mutate(
      { accountId: account.id, archived: !account.archived },
      {
        onSuccess: () => toast.success(account.archived ? 'Conta reativada.' : 'Conta arquivada.'),
        onError: (error) =>
          toast.error(error instanceof ApiError ? error.message : 'Não foi possível concluir.'),
      },
    );

  const renderCard = (account: Account) => (
    <li key={account.id} className="flex items-center gap-3 rounded-xl border bg-card p-4">
      <CategoryIcon icon={account.icon} color={account.color} size="lg" />
      {/* Sem largura para os dois, o saldo desce para baixo do nome. */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3">
        <Link
          to={`/contas/${account.id}`}
          className="min-w-0 flex-1 basis-32 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/70"
        >
          <span className="block truncate font-medium">{account.name}</span>
          <span className="block text-sm text-muted-foreground">
            {ACCOUNT_TYPE_LABELS[account.type]}
            {account.institution && ` · ${account.institution}`}
          </span>
          {account.savedCents > 0 && (
            <span className="block text-xs text-muted-foreground">
              <MoneyValue cents={account.savedCents} /> em cofrinhos
            </span>
          )}
        </Link>
        <div className="text-right">
          <span className="sr-only">Saldo:</span>
          <MoneyValue
            cents={account.balanceCents}
            className={
              account.balanceCents < 0 ? 'font-semibold text-destructive' : 'font-semibold'
            }
          />
          {account.savedCents > 0 && (
            <span className="block text-xs text-muted-foreground">
              Disponível <MoneyValue cents={account.availableCents} />
            </span>
          )}
        </div>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Ações da conta ${account.name}`}>
            <EllipsisVertical />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem asChild>
            <Link to={`/contas/${account.id}`}>
              <ReceiptText aria-hidden />
              Ver extrato
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to={`/contas/${account.id}`}>
              <PiggyBank aria-hidden />
              Cofrinhos
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog({ kind: 'edit', account })}>
            <Pencil aria-hidden />
            Editar
          </DropdownMenuItem>
          {!account.archived && (
            <DropdownMenuItem onSelect={() => setDialog({ kind: 'adjust', account })}>
              <Scale aria-hidden />
              Ajustar saldo
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => toggleArchive(account)}>
            {account.archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
            {account.archived ? 'Reativar' : 'Arquivar'}
          </DropdownMenuItem>
          {!account.hasMovements && (
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => setDialog({ kind: 'delete', account })}
            >
              <Trash2 aria-hidden />
              Excluir
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Contas"
        description="Saldos calculados pelas movimentações efetivadas."
        actions={
          <>
            <Button asChild variant="outline">
              <Link to="/categorias">
                <Tags aria-hidden />
                Categorias
              </Link>
            </Button>
            <Button onClick={() => setDialog({ kind: 'create' })}>
              <Plus aria-hidden />
              Nova conta
            </Button>
          </>
        }
      />

      {accounts.isError ? (
        <ErrorState
          message={accounts.error instanceof ApiError ? accounts.error.message : 'Tente novamente.'}
          onRetry={() => void accounts.refetch()}
          isRetrying={accounts.isFetching}
        />
      ) : accounts.isLoading ? (
        <div className="space-y-3" role="status" aria-label="Carregando contas">
          <Skeleton className="h-24 w-full max-w-sm" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Landmark}
          title="Nenhuma conta ainda"
          description="Cadastre sua conta corrente, poupança ou carteira para começar a acompanhar o saldo."
          action={
            <Button onClick={() => setDialog({ kind: 'create' })}>
              <Plus aria-hidden />
              Criar primeira conta
            </Button>
          }
        />
      ) : (
        <>
          <KpiCard
            label="Saldo total"
            icon={Wallet}
            valueCents={accounts.data?.totalBalanceCents ?? 0}
            hint={
              archived.some((item) => item.balanceCents !== 0)
                ? 'Inclui contas arquivadas com saldo.'
                : `${active.length} conta(s) ativa(s)`
            }
            className="max-w-sm"
          />
          <section aria-labelledby="active-accounts" className="space-y-3">
            <h2 id="active-accounts" className="text-lg font-semibold">
              Ativas
            </h2>
            {active.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma conta ativa.</p>
            ) : (
              <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 xl:grid-cols-2">
                {active.map(renderCard)}
              </ul>
            )}
          </section>
          {archived.length > 0 && (
            <section aria-labelledby="archived-accounts" className="space-y-3">
              <h2 id="archived-accounts" className="text-lg font-semibold text-muted-foreground">
                Arquivadas
              </h2>
              <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 opacity-80 xl:grid-cols-2">
                {archived.map(renderCard)}
              </ul>
            </section>
          )}
        </>
      )}

      <AccountFormDialog
        open={dialog?.kind === 'create' || dialog?.kind === 'edit'}
        onOpenChange={(open) => !open && setDialog(null)}
        account={dialog?.kind === 'edit' ? dialog.account : undefined}
      />
      {dialog?.kind === 'adjust' && (
        <AdjustmentDialog
          account={dialog.account}
          open
          onOpenChange={(open) => !open && setDialog(null)}
        />
      )}
      <ConfirmDialog
        open={dialog?.kind === 'delete'}
        onOpenChange={(open) => !open && setDialog(null)}
        title="Excluir conta?"
        description={`A conta "${dialog?.kind === 'delete' ? dialog.account.name : ''}" não tem movimentações e será excluída.`}
        confirmLabel="Excluir"
        destructive
        pending={remove.isPending}
        onConfirm={() => {
          if (dialog?.kind !== 'delete') return;
          remove.mutate(dialog.account.id, {
            onSuccess: () => {
              toast.success('Conta excluída.');
              setDialog(null);
            },
            onError: (error) =>
              toast.error(error instanceof ApiError ? error.message : 'Não foi possível excluir.'),
          });
        }}
      />
    </div>
  );
}
