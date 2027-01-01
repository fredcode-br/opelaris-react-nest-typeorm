import type { InvoiceDetail, InvoiceItem, InvoiceSummary } from '@opelaris/shared';
import { HandCoins, Plus, Scale, Trash2, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { CategoryIcon } from '@/components/data/category-icon';
import { ErrorState } from '@/components/feedback/error-state';
import { StatusBadge } from '@/components/feedback/status-badge';
import { MoneyValue } from '@/components/money/money-value';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/http';
import {
  useCards,
  useInvoice,
  useRemoveInvoiceAdjustment,
  useRemoveInvoiceCharge,
  useReverseInvoicePayment,
} from '../api/finance-api';
import { formatDate, invoiceLabel, invoiceStatus } from '../lib/finance-format';
import { ConfirmDialog } from './confirm-dialog';
import { InvoiceAdjustDialog, InvoiceChargeDialog, InvoicePaymentDialog } from './credit-dialogs';
import type { FinanceSheet } from './finance-forms-context';
import { HistoryList } from './history-list';
import { SideSheet } from './side-sheet';

const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Não foi possível concluir. Tente novamente.';

type Confirm =
  { kind: 'charge' | 'adjustment'; itemId: string } | { kind: 'payment'; paymentId: string } | null;

/** Resumo da fatura: total, crédito anterior, pago, restante e situação (RF075, RF076). */
export function InvoiceTotals({ invoice }: { invoice: InvoiceSummary }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={invoiceStatus(invoice)} />
        <span className="text-sm text-muted-foreground">
          Fecha em {formatDate(invoice.closingDate)} · vence em {formatDate(invoice.dueDate)}
        </span>
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Total label="Total" cents={invoice.totalCents} strong />
        <Total label="Pago" cents={invoice.paidCents} />
        <Total label="Falta pagar" cents={invoice.remainingCents} strong />
        {invoice.carriedCreditCents !== 0 && (
          <Total label="Crédito anterior" cents={-invoice.carriedCreditCents} />
        )}
      </dl>
    </div>
  );
}

function Total({ label, cents, strong }: { label: string; cents: number; strong?: boolean }) {
  return (
    <div className="rounded-lg border px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd>
        <MoneyValue cents={cents} className={strong ? 'text-lg font-semibold' : 'text-lg'} />
      </dd>
    </div>
  );
}

/**
 * Fatura com itens, encargos e pagamentos. `summary` é a linha da lista do cartão: a fatura
 * atual pode ainda não existir no banco (id nulo, sem itens).
 */
export function InvoicePanel({
  summary,
  payable,
  onOpen,
}: {
  summary: InvoiceSummary;
  /** Só a fatura atual e as anteriores podem ser pagas (faturas futuras, não). */
  payable: boolean;
  onOpen: (sheet: FinanceSheet) => void;
}) {
  const query = useInvoice(summary.id);
  if (!summary.id) {
    return (
      <div className="space-y-4">
        <InvoiceTotals invoice={summary} />
        <p className="rounded-lg bg-muted px-3 py-6 text-center text-sm text-muted-foreground">
          Nenhuma compra nesta fatura ainda.
        </p>
      </div>
    );
  }
  if (query.isError) {
    return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
  }
  if (!query.data) {
    return (
      <div className="space-y-3" role="status" aria-label="Carregando fatura">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  return <InvoiceContent invoice={query.data} payable={payable} onOpen={onOpen} />;
}

function InvoiceContent({
  invoice,
  payable,
  onOpen,
}: {
  invoice: InvoiceDetail;
  payable: boolean;
  onOpen: (sheet: FinanceSheet) => void;
}) {
  const invoiceId = invoice.id ?? '';
  const [dialog, setDialog] = useState<'pay' | 'charge' | 'adjust' | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const removeCharge = useRemoveInvoiceCharge();
  const removeAdjustment = useRemoveInvoiceAdjustment();
  const reverse = useReverseInvoicePayment();
  const canPay = payable && invoice.remainingCents > 0;

  return (
    <div className="space-y-6">
      <InvoiceTotals invoice={invoice} />
      <div className="flex flex-wrap gap-2">
        {canPay && (
          <Button onClick={() => setDialog('pay')}>
            <HandCoins aria-hidden />
            Pagar fatura
          </Button>
        )}
        <Button variant="outline" onClick={() => setDialog('charge')}>
          <Plus aria-hidden />
          Lançar encargo
        </Button>
        {invoice.totalCents >= 0 && (
          <Button variant="outline" onClick={() => setDialog('adjust')}>
            <Scale aria-hidden />
            Ajustar valor
          </Button>
        )}
      </div>

      <section aria-labelledby={`items-${invoiceId}`} className="space-y-2">
        <h3 id={`items-${invoiceId}`} className="text-sm font-semibold">
          Lançamentos da fatura
        </h3>
        {invoice.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum lançamento nesta fatura.</p>
        ) : (
          <ul className="divide-y rounded-xl border">
            {invoice.items.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                onOpen={onOpen}
                onRemove={() =>
                  setConfirm({
                    kind: item.kind === 'adjustment' ? 'adjustment' : 'charge',
                    itemId: item.id,
                  })
                }
              />
            ))}
          </ul>
        )}
      </section>

      {invoice.payments.length > 0 && (
        <section aria-labelledby={`payments-${invoiceId}`} className="space-y-2">
          <h3 id={`payments-${invoiceId}`} className="text-sm font-semibold">
            Pagamentos
          </h3>
          <ul className="divide-y rounded-xl border">
            {invoice.payments.map((payment) => (
              <li key={payment.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <MoneyValue
                    cents={payment.amountCents}
                    className={
                      payment.reversed ? 'text-muted-foreground line-through' : 'font-medium'
                    }
                  />
                  <p className="text-xs text-muted-foreground">
                    {formatDate(payment.paidOn)} · {payment.account.name}
                    {payment.reversed && ' · Estornado'}
                  </p>
                </div>
                {!payment.reversed && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirm({ kind: 'payment', paymentId: payment.id })}
                  >
                    <Undo2 aria-hidden />
                    Estornar
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <HistoryList kind="invoices" entityId={invoiceId} />

      {dialog === 'pay' && (
        <InvoicePaymentDialog invoice={invoice} onClose={() => setDialog(null)} />
      )}
      {dialog === 'charge' && (
        <InvoiceChargeDialog invoiceId={invoiceId} onClose={() => setDialog(null)} />
      )}
      {dialog === 'adjust' && (
        <InvoiceAdjustDialog invoice={invoice} onClose={() => setDialog(null)} />
      )}
      <ConfirmDialog
        open={confirm?.kind === 'charge'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title="Remover encargo?"
        description="O encargo sai da fatura e o total é recalculado."
        confirmLabel="Remover"
        destructive
        pending={removeCharge.isPending}
        onConfirm={() => {
          if (confirm?.kind !== 'charge') return;
          removeCharge.mutate(
            { invoiceId, itemId: confirm.itemId },
            {
              onSuccess: () => {
                toast.success('Encargo removido.');
                setConfirm(null);
              },
              onError: (error) => toast.error(errorMessage(error)),
            },
          );
        }}
      />
      <ConfirmDialog
        open={confirm?.kind === 'adjustment'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title="Remover ajuste?"
        description="O ajuste sai da fatura e o total é recalculado."
        confirmLabel="Remover"
        destructive
        pending={removeAdjustment.isPending}
        onConfirm={() => {
          if (confirm?.kind !== 'adjustment') return;
          removeAdjustment.mutate(
            { invoiceId, itemId: confirm.itemId },
            {
              onSuccess: () => {
                toast.success('Ajuste removido.');
                setConfirm(null);
              },
              onError: (error) => toast.error(errorMessage(error)),
            },
          );
        }}
      />
      <ConfirmDialog
        open={confirm?.kind === 'payment'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title="Estornar este pagamento?"
        description="O valor volta ao saldo da conta e a fatura fica com esse valor em aberto outra vez."
        confirmLabel="Estornar"
        pending={reverse.isPending}
        onConfirm={() => {
          if (confirm?.kind !== 'payment') return;
          reverse.mutate(
            { invoiceId, paymentId: confirm.paymentId },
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
    </div>
  );
}

const KIND_LABEL: Record<InvoiceItem['kind'], string> = {
  installment: 'Compra',
  charge: 'Encargo',
  credit: 'Crédito',
  adjustment: 'Ajuste',
};

function ItemRow({
  item,
  onOpen,
  onRemove,
}: {
  item: InvoiceItem;
  onOpen: (sheet: FinanceSheet) => void;
  onRemove: () => void;
}) {
  const purchaseId = item.purchaseId;
  const detail = [
    item.installmentsCount && item.installmentsCount > 1
      ? `Parcela ${item.installmentNumber}/${item.installmentsCount}`
      : KIND_LABEL[item.kind],
    item.purchaseDate && formatDate(item.purchaseDate),
    item.anticipated && 'antecipada',
    item.category?.name,
  ]
    .filter(Boolean)
    .join(' · ');
  const content = (
    <>
      {item.category && (
        <CategoryIcon icon={item.category.icon} color={item.category.color} size="sm" />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate">{item.description}</span>
        <span className="block text-xs text-muted-foreground">{detail}</span>
        {item.person && (
          <span className="block text-xs font-medium">Responsável: {item.person.name}</span>
        )}
      </span>
      <MoneyValue
        cents={item.amountCents}
        tone={item.kind === 'credit' ? 'income' : 'neutral'}
        className="font-medium"
      />
    </>
  );
  return (
    <li className="flex items-center gap-2 px-4 py-2 text-sm">
      {purchaseId ? (
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-3 rounded-md text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/70"
          onClick={() => onOpen({ kind: 'purchase-detail', id: purchaseId })}
        >
          {content}
        </button>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-3">{content}</div>
      )}
      {(item.kind === 'charge' || item.kind === 'adjustment') && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Remover ${item.kind === 'charge' ? 'encargo' : 'ajuste'} ${item.description}`}
          onClick={onRemove}
        >
          <Trash2 aria-hidden />
        </Button>
      )}
    </li>
  );
}

/** Fatura aberta de outra tela (extrato, parcela de uma compra). */
export function InvoiceDetailSheet({
  id,
  onClose,
  onOpen,
}: {
  id: string;
  onClose: () => void;
  onOpen: (sheet: FinanceSheet) => void;
}) {
  const query = useInvoice(id);
  const cards = useCards();
  const invoice = query.data;
  const currentClosing = cards.data?.items.find((card) => card.id === invoice?.cardId)
    ?.currentInvoice.closingDate;
  return (
    <SideSheet
      title={invoice ? `Fatura ${invoiceLabel(invoice.dueDate)} · ${invoice.card.name}` : 'Fatura'}
      onClose={onClose}
    >
      {query.isError ? (
        <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : !invoice ? (
        <div className="space-y-3" role="status" aria-label="Carregando fatura">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : (
        <InvoiceContent
          invoice={invoice}
          payable={Boolean(currentClosing) && invoice.closingDate <= (currentClosing ?? '')}
          onOpen={onOpen}
        />
      )}
    </SideSheet>
  );
}
