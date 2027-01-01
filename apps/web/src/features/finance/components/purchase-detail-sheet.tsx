import type { PurchaseDetail } from '@opelaris/shared';
import { Ban, CalendarClock, Copy, Pencil, Repeat, Scale, Undo2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { toast } from 'sonner';
import { CategoryIcon } from '@/components/data/category-icon';
import { ErrorState } from '@/components/feedback/error-state';
import { StatusBadge } from '@/components/feedback/status-badge';
import { MoneyValue } from '@/components/money/money-value';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/http';
import { useCancelPurchase, usePurchase } from '../api/finance-api';
import {
  canAnticipate,
  formatDate,
  INSTALLMENT_STATUS_LABELS,
  invoiceLabel,
} from '../lib/finance-format';
import { ConfirmDialog } from './confirm-dialog';
import { PurchaseAnticipateDialog, PurchaseRefundDialog } from './credit-dialogs';
import type { FinanceSheet } from './finance-forms-context';
import { HistoryList } from './history-list';
import { InstallmentAmountsDialog } from './installment-amounts-dialog';
import { SideSheet } from './side-sheet';

const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Não foi possível concluir. Tente novamente.';

type Dialog = 'refund' | 'anticipate' | 'cancel' | 'installments' | null;

/** Compra no cartão: parcelas e situação (RF093), estorno, antecipação, cancelamento, histórico. */
export function PurchaseDetailSheet({
  id,
  onClose,
  onOpen,
}: {
  id: string;
  onClose: () => void;
  onOpen: (sheet: FinanceSheet) => void;
}) {
  const query = usePurchase(id);
  const cancel = useCancelPurchase();
  const [dialog, setDialog] = useState<Dialog>(null);
  const purchase = query.data;

  return (
    <SideSheet title={purchase?.description ?? 'Compra no cartão'} onClose={onClose}>
      {query.isError ? (
        <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : !purchase ? (
        <div className="space-y-3" role="status" aria-label="Carregando compra">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : (
        <div className="space-y-6">
          <Summary purchase={purchase} />
          <Actions purchase={purchase} onDialog={setDialog} onOpen={onOpen} />
          <Installments
            purchase={purchase}
            onOpen={onOpen}
            onAdjust={() => setDialog('installments')}
          />
          {purchase.credits.length > 0 && <Credits purchase={purchase} onOpen={onOpen} />}
          <HistoryList kind="purchases" entityId={purchase.id} />
        </div>
      )}

      {purchase && dialog === 'refund' && (
        <PurchaseRefundDialog purchase={purchase} onClose={() => setDialog(null)} />
      )}
      {purchase && dialog === 'anticipate' && (
        <PurchaseAnticipateDialog purchase={purchase} onClose={() => setDialog(null)} />
      )}
      {purchase && dialog === 'installments' && (
        <InstallmentAmountsDialog purchase={purchase} onClose={() => setDialog(null)} />
      )}
      <ConfirmDialog
        open={dialog === 'cancel'}
        onOpenChange={(open) => !open && setDialog(null)}
        title="Cancelar compra?"
        description="As parcelas e os estornos ainda não faturados saem das faturas. O que já foi faturado volta como crédito na próxima fatura não paga."
        confirmLabel="Cancelar compra"
        destructive
        pending={cancel.isPending}
        onConfirm={() =>
          cancel.mutate(id, {
            onSuccess: () => {
              toast.success('Compra cancelada.');
              setDialog(null);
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

function Summary({ purchase }: { purchase: PurchaseDetail }) {
  const canceled = purchase.status === 'canceled';
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <CategoryIcon icon={purchase.category.icon} color={purchase.category.color} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="text-2xl font-semibold">
            <MoneyValue cents={purchase.totalCents} tone="expense" />
          </p>
          {canceled ? (
            <StatusBadge status="canceled" />
          ) : (
            <p className="text-sm text-muted-foreground">
              {purchase.installmentsCount > 1
                ? `${purchase.installmentsCount} parcelas · ${purchase.settledCount} paga(s)`
                : 'À vista'}
            </p>
          )}
        </div>
      </div>
      <dl className="divide-y rounded-xl border px-4">
        <Row label="Cartão">{purchase.card.name}</Row>
        <Row label="Categoria">
          {[purchase.category.parentName, purchase.category.name].filter(Boolean).join(' › ')}
        </Row>
        <Row label="Data da compra">{formatDate(purchase.date)}</Row>
        {!canceled && (
          <>
            <Row label="Já pago">
              <MoneyValue cents={purchase.settledCents} />
            </Row>
            <Row label="Falta pagar">
              <MoneyValue cents={purchase.remainingCents} className="font-medium" />
            </Row>
          </>
        )}
        {purchase.creditedCents > 0 && (
          <Row label="Créditos (estornos e descontos)">
            <MoneyValue cents={purchase.creditedCents} />
          </Row>
        )}
        {purchase.person && (
          <Row label="Responsável">
            {purchase.person.name}
            {!canceled && (
              <span className="block text-xs text-muted-foreground">
                Entra na receita a receber dela, no fechamento de cada fatura
              </span>
            )}
          </Row>
        )}
        {purchase.notes && <Row label="Observações">{purchase.notes}</Row>}
      </dl>
    </div>
  );
}

function Actions({
  purchase,
  onDialog,
  onOpen,
}: {
  purchase: PurchaseDetail;
  onDialog: (dialog: Dialog) => void;
  onOpen: (sheet: FinanceSheet) => void;
}) {
  const canceled = purchase.status === 'canceled';
  const hasFuture = purchase.installments.some(canAnticipate);
  const refundable = purchase.totalCents - purchase.creditedCents > 0;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {!canceled && (
          <Button variant="outline" onClick={() => onOpen({ kind: 'purchase-edit', purchase })}>
            <Pencil aria-hidden />
            Editar
          </Button>
        )}
        <Button
          variant="outline"
          onClick={() =>
            onOpen({
              kind: 'purchase-form',
              draft: {
                cardId: purchase.card.archived ? null : purchase.card.id,
                description: purchase.description,
                totalCents: purchase.totalCents,
                installments: purchase.installmentsCount,
                categoryId: purchase.category.archived ? null : purchase.category.id,
                notes: purchase.notes,
                personId: purchase.person?.id,
              },
            })
          }
        >
          <Copy aria-hidden />
          Duplicar
        </Button>
        {purchase.recurrenceId && (
          <Button
            variant="outline"
            onClick={() => onOpen({ kind: 'recurrence-detail', id: purchase.recurrenceId ?? '' })}
          >
            <Repeat aria-hidden />
            Ver recorrência
          </Button>
        )}
        {!canceled && hasFuture && (
          <Button variant="outline" onClick={() => onDialog('anticipate')}>
            <CalendarClock aria-hidden />
            Antecipar parcelas
          </Button>
        )}
        {!canceled && refundable && (
          <Button variant="outline" onClick={() => onDialog('refund')}>
            <Undo2 aria-hidden />
            Estornar parte
          </Button>
        )}
        {!canceled && (
          <Button variant="outline" onClick={() => onDialog('cancel')}>
            <Ban aria-hidden />
            Cancelar
          </Button>
        )}
      </div>
      {!canceled && purchase.locked && (
        <p className="text-xs text-muted-foreground">
          Já há parcela em fatura fechada ou paga: valor, parcelas, data e cartão não podem mais ser
          editados. Para corrigir, cancele e lance de novo.
        </p>
      )}
    </div>
  );
}

function Installments({
  purchase,
  onOpen,
  onAdjust,
}: {
  purchase: PurchaseDetail;
  onOpen: (sheet: FinanceSheet) => void;
  onAdjust: () => void;
}) {
  // Com uma só parcela livre, o total fixo não deixa nada para mudar.
  const canAdjust = purchase.installments.filter((item) => item.adjustable).length > 1;
  return (
    <section aria-labelledby="installments-title" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 id="installments-title" className="text-sm font-semibold">
          Parcelas
        </h3>
        {canAdjust && (
          <Button variant="ghost" size="sm" onClick={onAdjust}>
            <Scale aria-hidden />
            Ajustar valores
          </Button>
        )}
      </div>
      <ul className="divide-y rounded-xl border">
        {purchase.installments.map((item) => {
          const invoiceId = item.invoiceId;
          return (
            <li key={item.id} className="flex items-center gap-3 px-4 py-2 text-sm">
              <span className="w-12 shrink-0 text-muted-foreground tabular-nums">
                {item.number}/{purchase.installmentsCount}
              </span>
              <div className="min-w-0 flex-1">
                <MoneyValue cents={item.amountCents} className="font-medium" />
                <p className="text-xs text-muted-foreground">
                  {INSTALLMENT_STATUS_LABELS[item.status]}
                  {item.anticipated && ' · antecipada'}
                </p>
              </div>
              {item.dueDate && invoiceId && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onOpen({ kind: 'invoice-detail', id: invoiceId })}
                >
                  Fatura {invoiceLabel(item.dueDate)}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Credits({
  purchase,
  onOpen,
}: {
  purchase: PurchaseDetail;
  onOpen: (sheet: FinanceSheet) => void;
}) {
  return (
    <section aria-labelledby="credits-title" className="space-y-2">
      <h3 id="credits-title" className="text-sm font-semibold">
        Créditos
      </h3>
      <ul className="divide-y rounded-xl border">
        {purchase.credits.map((credit) => (
          <li key={credit.id} className="flex items-center gap-3 px-4 py-2 text-sm">
            <div className="min-w-0 flex-1">
              <MoneyValue cents={credit.amountCents} tone="income" className="font-medium" />
              <p className="truncate text-xs text-muted-foreground">{credit.description}</p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onOpen({ kind: 'invoice-detail', id: credit.invoiceId })}
            >
              Fatura {invoiceLabel(credit.dueDate)}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
