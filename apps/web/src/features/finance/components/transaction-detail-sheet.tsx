import { type TransactionDetail } from '@opelaris/shared';
import {
  ArrowLeftRight,
  Ban,
  Copy,
  CreditCard,
  HandCoins,
  Pencil,
  Repeat,
  Trash2,
  Undo2,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { toast } from 'sonner';
import { CategoryIcon } from '@/components/data/category-icon';
import { ErrorState } from '@/components/feedback/error-state';
import { StatusBadge } from '@/components/feedback/status-badge';
import { MoneyValue } from '@/components/money/money-value';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/http';
import {
  useCancelTransaction,
  useDeleteTransaction,
  useReverseSettlement,
  useTransaction,
} from '../api/finance-api';
import { formatDate, transactionStatus } from '../lib/finance-format';
import { ConfirmDialog } from './confirm-dialog';
import type { FinanceSheet } from './finance-forms-context';
import { HistoryList } from './history-list';
import { SettlementDialog } from './settlement-dialog';
import { SideSheet } from './side-sheet';

type Confirm =
  | { kind: 'cancel' }
  | { kind: 'delete'; following: boolean }
  | { kind: 'reverse'; settlementId: string }
  | null;

const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Não foi possível concluir. Tente novamente.';

/** Detalhe do lançamento: pagamentos, estornos (Q-13), ações e histórico. */
export function TransactionDetailSheet({
  id,
  onClose,
  onOpen,
}: {
  id: string;
  onClose: () => void;
  onOpen: (sheet: FinanceSheet) => void;
}) {
  const query = useTransaction(id);
  const cancel = useCancelTransaction();
  const remove = useDeleteTransaction();
  const reverse = useReverseSettlement();
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [settling, setSettling] = useState(false);
  const transaction = query.data;
  const deleteFollowing = confirm?.kind === 'delete' && confirm.following;

  return (
    <SideSheet title={transaction?.description ?? 'Lançamento'} onClose={onClose}>
      {query.isError ? (
        <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : !transaction ? (
        <div className="space-y-3" role="status" aria-label="Carregando lançamento">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : (
        <div className="space-y-6">
          <Summary transaction={transaction} />
          <Actions
            transaction={transaction}
            onSettle={() => setSettling(true)}
            onConfirm={setConfirm}
            onOpen={onOpen}
          />
          <Installments transaction={transaction} onOpen={onOpen} />
          <CardItems transaction={transaction} onOpen={onOpen} />
          <Settlements
            transaction={transaction}
            onReverse={(settlementId) => setConfirm({ kind: 'reverse', settlementId })}
          />
          <HistoryList kind="transactions" entityId={transaction.id} />
        </div>
      )}

      {transaction && settling && (
        <SettlementDialog transaction={transaction} onClose={() => setSettling(false)} />
      )}
      <ConfirmDialog
        open={confirm?.kind === 'cancel'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title="Cancelar lançamento?"
        description={
          transaction?.cardId
            ? 'A pessoa deixa de dever este valor, e o que já foi recebido é estornado. A fatura do cartão não muda.'
            : 'Todos os pagamentos deste lançamento serão estornados e ele ficará como cancelado no histórico.'
        }
        confirmLabel="Cancelar lançamento"
        destructive
        pending={cancel.isPending}
        onConfirm={() =>
          cancel.mutate(id, {
            onSuccess: () => {
              toast.success('Lançamento cancelado.');
              setConfirm(null);
            },
            onError: (error) => toast.error(errorMessage(error)),
          })
        }
      />
      <ConfirmDialog
        open={confirm?.kind === 'delete'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={deleteFollowing ? 'Excluir esta e as próximas parcelas?' : 'Excluir lançamento?'}
        description={
          deleteFollowing
            ? 'As parcelas pendentes, desta em diante, serão excluídas definitivamente. As que já tiveram pagamento ficam.'
            : 'O lançamento pendente será excluído definitivamente.'
        }
        confirmLabel="Excluir"
        destructive
        pending={remove.isPending}
        onConfirm={() =>
          remove.mutate(
            { transactionId: id, following: deleteFollowing },
            {
              onSuccess: () => {
                toast.success(deleteFollowing ? 'Parcelas excluídas.' : 'Lançamento excluído.');
                onClose();
              },
              onError: (error) => toast.error(errorMessage(error)),
            },
          )
        }
      />
      <ConfirmDialog
        open={confirm?.kind === 'reverse'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title="Estornar este pagamento?"
        description="O valor volta ao saldo da conta e o lançamento fica pendente outra vez."
        confirmLabel="Estornar"
        pending={reverse.isPending}
        onConfirm={() => {
          if (confirm?.kind !== 'reverse') return;
          reverse.mutate(
            { transactionId: id, settlementId: confirm.settlementId },
            {
              onSuccess: () => {
                toast.success('Pagamento estornado.');
                setConfirm(null);
              },
              onError: (error) => toast.error(errorMessage(error)),
            },
          );
        }}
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

function Summary({ transaction }: { transaction: TransactionDetail }) {
  const isIncome = transaction.type === 'income';
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <CategoryIcon
          icon={transaction.category.icon}
          color={transaction.category.color}
          size="lg"
        />
        <div className="min-w-0 flex-1">
          <p className="text-2xl font-semibold">
            <MoneyValue cents={transaction.amountCents} tone={isIncome ? 'income' : 'expense'} />
          </p>
          <StatusBadge status={transactionStatus(transaction)} />
        </div>
      </div>
      <dl className="divide-y rounded-xl border px-4">
        <Row label="Tipo">{isIncome ? 'Receita' : 'Despesa'}</Row>
        {transaction.installment && (
          <Row label="Parcela">
            {transaction.installment.number} de {transaction.installment.count}
          </Row>
        )}
        <Row label="Categoria">
          {[transaction.category.parentName, transaction.category.name].filter(Boolean).join(' › ')}
        </Row>
        <Row label="Conta">{transaction.account.name}</Row>
        <Row label="Data">{formatDate(transaction.date)}</Row>
        <Row label="Vencimento">{formatDate(transaction.dueDate)}</Row>
        {transaction.status !== 'canceled' && (
          <>
            <Row label={isIncome ? 'Recebido' : 'Pago'}>
              <MoneyValue cents={transaction.settledCents} />
            </Row>
            <Row label="Restante">
              <MoneyValue cents={transaction.remainingCents} className="font-medium" />
            </Row>
          </>
        )}
        {transaction.person && <Row label="Responsável">{transaction.person.name}</Row>}
        {transaction.notes && <Row label="Observações">{transaction.notes}</Row>}
      </dl>
    </div>
  );
}

function Actions({
  transaction,
  onSettle,
  onConfirm,
  onOpen,
}: {
  transaction: TransactionDetail;
  onSettle: () => void;
  onConfirm: (confirm: Confirm) => void;
  onOpen: (sheet: FinanceSheet) => void;
}) {
  const isFee = Boolean(transaction.transferId);
  const canceled = transaction.status === 'canceled';
  const { cardId, invoiceId, recurrenceId } = transaction;
  const deletable =
    transaction.status === 'pending' && transaction.settlements.length === 0 && !isFee && !cardId;
  const hasFollowing = transaction.installments.some(
    (item) =>
      item.number > (transaction.installment?.number ?? 0) &&
      item.status === 'pending' &&
      item.settledCents === 0,
  );

  if (isFee) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">
          Esta é a tarifa de uma transferência: ela é paga, alterada e estornada junto com a
          transferência.
        </p>
        <Button
          variant="outline"
          onClick={() => onOpen({ kind: 'transfer-detail', id: transaction.transferId ?? '' })}
        >
          <ArrowLeftRight aria-hidden />
          Ver transferência
        </Button>
      </div>
    );
  }

  const buttons = (
    <div className="flex flex-wrap gap-2">
      {transaction.status === 'pending' && (
        <Button onClick={onSettle}>
          <HandCoins aria-hidden />
          {transaction.type === 'income' ? 'Receber' : 'Pagar'}
        </Button>
      )}
      {!canceled && (
        <Button variant="outline" onClick={() => onOpen({ kind: 'transaction-edit', transaction })}>
          <Pencil aria-hidden />
          Editar
        </Button>
      )}
      <Button
        variant="outline"
        onClick={() =>
          onOpen({
            kind: 'transaction-form',
            draft: {
              type: transaction.type,
              description: transaction.description,
              amountCents: transaction.amountCents,
              categoryId: transaction.category.archived ? null : transaction.category.id,
              accountId: transaction.account.archived ? null : transaction.account.id,
              notes: transaction.notes,
              personId: transaction.person?.id,
            },
          })
        }
      >
        <Copy aria-hidden />
        Duplicar
      </Button>
      {recurrenceId && (
        <Button
          variant="outline"
          onClick={() => onOpen({ kind: 'recurrence-detail', id: recurrenceId })}
        >
          <Repeat aria-hidden />
          Ver recorrência
        </Button>
      )}
      {invoiceId && (
        <Button variant="outline" onClick={() => onOpen({ kind: 'invoice-detail', id: invoiceId })}>
          <CreditCard aria-hidden />
          Ver fatura
        </Button>
      )}
      {!canceled && (
        <Button variant="outline" onClick={() => onConfirm({ kind: 'cancel' })}>
          <Ban aria-hidden />
          Cancelar
        </Button>
      )}
      {deletable && (
        <Button
          variant="ghost"
          className="text-destructive"
          onClick={() => onConfirm({ kind: 'delete', following: false })}
        >
          <Trash2 aria-hidden />
          Excluir
        </Button>
      )}
      {deletable && hasFollowing && (
        <Button
          variant="ghost"
          className="text-destructive"
          onClick={() => onConfirm({ kind: 'delete', following: true })}
        >
          <Trash2 aria-hidden />
          Excluir esta e as próximas
        </Button>
      )}
    </div>
  );
  if (!cardId) return buttons;
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">
        Soma as compras desta pessoa na fatura. Valor, datas e responsável mudam pelas compras.
      </p>
      {buttons}
    </div>
  );
}

/** As parcelas lançadas do mesmo parcelamento (Q-35). */
function Installments({
  transaction,
  onOpen,
}: {
  transaction: TransactionDetail;
  onOpen: (sheet: FinanceSheet) => void;
}) {
  const { installment, installments } = transaction;
  if (!installment) return null;
  return (
    <section aria-labelledby="installments-title" className="space-y-2">
      <h3 id="installments-title" className="text-sm font-semibold">
        Parcelas lançadas
      </h3>
      <ul className="divide-y rounded-xl border">
        {installments.map((item) => (
          <li key={item.id} className="flex items-center gap-3 px-4 py-2 text-sm">
            <span className="w-14 shrink-0 font-medium">
              {item.number}/{installment.count}
            </span>
            <div className="min-w-0 flex-1">
              <MoneyValue cents={item.amountCents} />
              <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                {formatDate(item.dueDate)}
                <StatusBadge status={transactionStatus(item)} />
              </p>
            </div>
            {item.id === transaction.id ? (
              <span className="text-xs text-muted-foreground">Esta</span>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Ver parcela ${item.number}`}
                onClick={() => onOpen({ kind: 'transaction-detail', id: item.id })}
              >
                Ver
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Compras que formam a receita a receber do cartão (Q-32). */
function CardItems({
  transaction,
  onOpen,
}: {
  transaction: TransactionDetail;
  onOpen: (sheet: FinanceSheet) => void;
}) {
  const { cardItems } = transaction;
  if (cardItems.length === 0) return null;
  const adjustment =
    transaction.amountCents - cardItems.reduce((sum, item) => sum + item.amountCents, 0);
  return (
    <section aria-labelledby="card-items-title" className="space-y-2">
      <h3 id="card-items-title" className="text-sm font-semibold">
        Compras no cartão
      </h3>
      <ul className="divide-y rounded-xl border">
        {cardItems.map((item) => (
          <li
            key={`${item.purchaseId}:${item.description}`}
            className="flex items-center gap-3 px-4 py-2 text-sm"
          >
            <span className="min-w-0 flex-1 truncate">{item.description}</span>
            <MoneyValue cents={item.amountCents} />
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Ver ${item.description}`}
              onClick={() => onOpen({ kind: 'purchase-detail', id: item.purchaseId })}
            >
              Ver
            </Button>
          </li>
        ))}
        {adjustment !== 0 && transaction.status !== 'canceled' && (
          <li className="flex items-center gap-3 px-4 py-2 text-sm">
            <span className="min-w-0 flex-1 text-muted-foreground">Estornos e ajustes</span>
            <MoneyValue cents={adjustment} />
          </li>
        )}
      </ul>
    </section>
  );
}

function Settlements({
  transaction,
  onReverse,
}: {
  transaction: TransactionDetail;
  onReverse: (settlementId: string) => void;
}) {
  if (transaction.settlements.length === 0) return null;
  const isIncome = transaction.type === 'income';
  return (
    <section aria-labelledby="settlements-title" className="space-y-2">
      <h3 id="settlements-title" className="text-sm font-semibold">
        {isIncome ? 'Recebimentos' : 'Pagamentos'}
      </h3>
      <ul className="divide-y rounded-xl border">
        {transaction.settlements.map((settlement) => (
          <li key={settlement.id} className="flex items-center gap-3 px-4 py-2 text-sm">
            <div className="min-w-0 flex-1">
              <MoneyValue
                cents={settlement.amountCents}
                className={
                  settlement.reversedAt ? 'text-muted-foreground line-through' : 'font-medium'
                }
              />
              <p className="text-xs text-muted-foreground">
                {formatDate(settlement.settledOn)} · {settlement.account.name}
                {settlement.reversedAt && ' · Estornado'}
              </p>
            </div>
            {!settlement.reversedAt && !transaction.transferId && (
              <Button variant="ghost" size="sm" onClick={() => onReverse(settlement.id)}>
                <Undo2 aria-hidden />
                Estornar
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
