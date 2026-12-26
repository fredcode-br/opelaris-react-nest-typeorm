import { CARD_BRAND_LABELS, type Card } from '@opelaris/shared';
import {
  Archive,
  ArchiveRestore,
  CreditCard,
  EllipsisVertical,
  Pencil,
  Plus,
  ReceiptText,
  Repeat,
  ShoppingBag,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { CategoryIcon } from '@/components/data/category-icon';
import { KpiCard } from '@/components/data/kpi-card';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { StatusBadge } from '@/components/feedback/status-badge';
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
import { useArchiveCard, useCards, useDeleteCard } from '../api/finance-api';
import { CardFormDialog } from '../components/card-form-dialog';
import { ConfirmDialog } from '../components/confirm-dialog';
import { useFinanceForms } from '../components/finance-forms-context';
import { LimitBar } from '../components/limit-bar';
import { formatDate, invoiceStatus } from '../lib/finance-format';

type Dialog = { kind: 'create' } | { kind: 'edit' | 'delete'; card: Card } | null;

const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Não foi possível concluir.';

/** Cartões de crédito (LR007): limite usado e disponível e fatura atual, calculados pela API. */
export default function CardsPage() {
  useDocumentTitle('Cartões');
  const cards = useCards();
  const archive = useArchiveCard();
  const remove = useDeleteCard();
  const forms = useFinanceForms();
  const [dialog, setDialog] = useState<Dialog>(null);

  const items = cards.data?.items ?? [];
  const active = items.filter((item) => !item.archived);
  const archived = items.filter((item) => item.archived);

  const toggleArchive = (card: Card) =>
    archive.mutate(
      { cardId: card.id, archived: !card.archived },
      {
        onSuccess: () => toast.success(card.archived ? 'Cartão reativado.' : 'Cartão arquivado.'),
        onError: (error) => toast.error(errorMessage(error)),
      },
    );

  const renderCard = (card: Card) => (
    <li key={card.id} className="space-y-4 rounded-xl border bg-card p-4">
      <div className="flex items-center gap-3">
        <CategoryIcon icon={card.icon} color={card.color} size="lg" />
        <Link
          to={`/cartoes/${card.id}`}
          className="min-w-0 flex-1 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/70"
        >
          <span className="block truncate font-medium">{card.name}</span>
          <span className="block text-sm text-muted-foreground">
            {[card.institution, CARD_BRAND_LABELS[card.brand]].filter(Boolean).join(' · ')}
          </span>
        </Link>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={`Ações do cartão ${card.name}`}>
              <EllipsisVertical />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem asChild>
              <Link to={`/cartoes/${card.id}`}>
                <ReceiptText aria-hidden />
                Ver faturas
              </Link>
            </DropdownMenuItem>
            {!card.archived && (
              <DropdownMenuItem
                onSelect={() => forms.open({ kind: 'purchase-form', draft: { cardId: card.id } })}
              >
                <ShoppingBag aria-hidden />
                Nova compra
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => setDialog({ kind: 'edit', card })}>
              <Pencil aria-hidden />
              Editar
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => toggleArchive(card)}>
              {card.archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
              {card.archived ? 'Reativar' : 'Arquivar'}
            </DropdownMenuItem>
            {!card.hasHistory && (
              <DropdownMenuItem
                variant="destructive"
                onSelect={() => setDialog({ kind: 'delete', card })}
              >
                <Trash2 aria-hidden />
                Excluir
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <LimitBar card={card} />
      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-sm">
        <div>
          <span className="text-muted-foreground">Fatura atual: </span>
          <MoneyValue cents={card.currentInvoice.totalCents} className="font-medium" />
          <span className="block text-xs text-muted-foreground">
            Fecha em {formatDate(card.currentInvoice.closingDate)} · vence em{' '}
            {formatDate(card.currentInvoice.dueDate)}
          </span>
        </div>
        <StatusBadge status={invoiceStatus(card.currentInvoice)} />
      </div>
      <p className="text-xs text-muted-foreground">
        Melhor dia de compra: dia {card.bestPurchaseDay}
      </p>
      {card.overdueInvoices > 0 && (
        <p className="flex items-center gap-1 text-sm font-medium text-destructive">
          <TriangleAlert aria-hidden className="size-4" />
          {card.overdueInvoices === 1
            ? '1 fatura vencida'
            : `${card.overdueInvoices} faturas vencidas`}
        </p>
      )}
    </li>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cartões"
        description="Compras no cartão entram na fatura; o saldo da conta só muda quando você paga a fatura."
        actions={
          <>
            {items.length > 0 && (
              <Button variant="outline" asChild>
                <Link to="/cartoes/recorrentes">
                  <Repeat aria-hidden />
                  Recorrentes
                </Link>
              </Button>
            )}
            {active.length > 0 && (
              <Button
                variant="outline"
                onClick={() => forms.open({ kind: 'purchase-form', draft: {} })}
              >
                <ShoppingBag aria-hidden />
                Nova compra
              </Button>
            )}
            <Button onClick={() => setDialog({ kind: 'create' })}>
              <Plus aria-hidden />
              Novo cartão
            </Button>
          </>
        }
      />

      {cards.isError ? (
        <ErrorState
          message={errorMessage(cards.error)}
          onRetry={() => void cards.refetch()}
          isRetrying={cards.isFetching}
        />
      ) : cards.isLoading ? (
        <div className="space-y-3" role="status" aria-label="Carregando cartões">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title="Nenhum cartão ainda"
          description="Cadastre seu cartão de crédito para acompanhar compras parceladas, faturas e limite."
          action={
            <Button onClick={() => setDialog({ kind: 'create' })}>
              <Plus aria-hidden />
              Cadastrar primeiro cartão
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3 md:max-lg:grid-cols-1">
            <KpiCard
              label="Limite total"
              icon={CreditCard}
              valueCents={cards.data?.totals.limitCents}
            />
            <KpiCard label="Limite usado" valueCents={cards.data?.totals.usedCents} />
            <KpiCard
              label="Limite disponível"
              valueCents={cards.data?.totals.availableCents}
              hint={`${active.length} cartão(ões) ativo(s)`}
            />
          </div>
          <section aria-labelledby="active-cards" className="space-y-3">
            <h2 id="active-cards" className="text-lg font-semibold">
              Ativos
            </h2>
            {active.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum cartão ativo.</p>
            ) : (
              <ul className="grid gap-3 lg:grid-cols-2">{active.map(renderCard)}</ul>
            )}
          </section>
          {archived.length > 0 && (
            <section aria-labelledby="archived-cards" className="space-y-3">
              <h2 id="archived-cards" className="text-lg font-semibold text-muted-foreground">
                Arquivados
              </h2>
              <ul className="grid gap-3 opacity-80 lg:grid-cols-2">{archived.map(renderCard)}</ul>
            </section>
          )}
        </>
      )}

      <CardFormDialog
        open={dialog?.kind === 'create' || dialog?.kind === 'edit'}
        onOpenChange={(open) => !open && setDialog(null)}
        card={dialog?.kind === 'edit' ? dialog.card : undefined}
      />
      <ConfirmDialog
        open={dialog?.kind === 'delete'}
        onOpenChange={(open) => !open && setDialog(null)}
        title="Excluir cartão?"
        description="O cartão não tem compras nem faturas e será excluído definitivamente."
        confirmLabel="Excluir"
        destructive
        pending={remove.isPending}
        onConfirm={() => {
          if (dialog?.kind !== 'delete') return;
          remove.mutate(dialog.card.id, {
            onSuccess: () => {
              toast.success('Cartão excluído.');
              setDialog(null);
            },
            onError: (error) => toast.error(errorMessage(error)),
          });
        }}
      />
    </div>
  );
}
