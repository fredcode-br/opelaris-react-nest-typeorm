import { CARD_BRAND_LABELS, type InvoiceSummary, type Purchase } from '@opelaris/shared';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  FilterX,
  Pencil,
  Search,
  ShoppingBag,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { CategoryIcon } from '@/components/data/category-icon';
import { type DataColumn, DataTable, Pagination } from '@/components/data/data-table';
import { FilterPanel } from '@/components/data/filter-panel';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { StatusBadge } from '@/components/feedback/status-badge';
import { PageHeader } from '@/components/layout/page-header';
import { MoneyInput } from '@/components/money/money-input';
import { MoneyValue } from '@/components/money/money-value';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { ApiError } from '@/lib/http';
import { useCard, useCardInvoices, usePurchases } from '../api/finance-api';
import { CardFormDialog } from '../components/card-form-dialog';
import { useFinanceForms } from '../components/finance-forms-context';
import { CategorySelect } from '../components/finance-selects';
import { InvoicePanel } from '../components/invoice-panel';
import { LimitBar } from '../components/limit-bar';
import { formatDate, invoiceLabel } from '../lib/finance-format';

const ALL = 'all';

const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Tente novamente.';

/** Cartão: limite, faturas atual/anteriores/futuras (RF076) e compras com filtros (RF069). */
export default function CardDetailPage() {
  const { cardId = '' } = useParams();
  const card = useCard(cardId);
  const forms = useFinanceForms();
  const [editing, setEditing] = useState(false);
  useDocumentTitle(card.data?.name ?? 'Cartão');

  if (card.isError) {
    return (
      <div className="space-y-4">
        <BackLink />
        <ErrorState message={errorMessage(card.error)} onRetry={() => void card.refetch()} />
      </div>
    );
  }
  if (!card.data) {
    return (
      <div className="space-y-3" role="status" aria-label="Carregando cartão">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  const data = card.data;

  return (
    <div className="space-y-6">
      <BackLink />
      <PageHeader
        title={data.name}
        description={[
          data.institution,
          CARD_BRAND_LABELS[data.brand],
          `fecha dia ${data.closingDay}`,
          `vence dia ${data.dueDay}`,
          `melhor dia de compra: ${data.bestPurchaseDay}`,
        ]
          .filter(Boolean)
          .join(' · ')}
        actions={
          <>
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil aria-hidden />
              Editar cartão
            </Button>
            {!data.archived && (
              <Button
                onClick={() => forms.open({ kind: 'purchase-form', draft: { cardId: data.id } })}
              >
                <ShoppingBag aria-hidden />
                Nova compra
              </Button>
            )}
          </>
        }
      />
      <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
        <CategoryIcon icon={data.icon} color={data.color} size="lg" />
        <div className="min-w-0 flex-1">
          <LimitBar card={data} />
        </div>
      </div>

      <Invoices cardId={data.id} currentClosing={data.currentInvoice.closingDate} />
      <Purchases cardId={data.id} />

      <CardFormDialog open={editing} onOpenChange={setEditing} card={data} />
    </div>
  );
}

function BackLink() {
  return (
    <Button asChild variant="ghost" size="sm" className="-ml-2">
      <Link to="/cartoes">
        <ArrowLeft aria-hidden />
        Cartões
      </Link>
    </Button>
  );
}

function Invoices({ cardId, currentClosing }: { cardId: string; currentClosing: string }) {
  const forms = useFinanceForms();
  const invoices = useCardInvoices(cardId);
  const [selected, setSelected] = useState<string | null>(null);
  const list = invoices.data ?? [];
  const currentIndex = list.findIndex((item) => item.closingDate === currentClosing);
  const index = (() => {
    const chosen = list.findIndex((item) => item.closingDate === selected);
    return chosen >= 0 ? chosen : Math.max(0, currentIndex);
  })();
  const invoice: InvoiceSummary | undefined = list[index];
  const go = (next: number) => setSelected(list[next]?.closingDate ?? null);
  const when = (item: InvoiceSummary) =>
    item.closingDate === currentClosing
      ? 'Fatura atual'
      : item.closingDate < currentClosing
        ? 'Fatura anterior'
        : 'Fatura futura';

  return (
    <section aria-labelledby="invoices-title" className="space-y-4 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="invoices-title" className="text-lg font-semibold">
          Faturas
        </h2>
        {invoice && (
          <div className="flex w-full items-center gap-1 sm:w-auto">
            <Button
              variant="outline"
              size="icon"
              aria-label="Fatura anterior"
              disabled={index <= 0}
              onClick={() => go(index - 1)}
            >
              <ChevronLeft aria-hidden />
            </Button>
            <Select value={invoice.closingDate} onValueChange={(value) => setSelected(value)}>
              <SelectTrigger aria-label="Escolher fatura" className="min-w-0 flex-1 sm:w-52">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {list.map((item) => (
                  <SelectItem key={item.closingDate} value={item.closingDate}>
                    {invoiceLabel(item.dueDate)}
                    {item.closingDate === currentClosing && ' (atual)'}
                    {item.overdue && ' · vencida'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="icon"
              aria-label="Próxima fatura"
              disabled={index >= list.length - 1}
              onClick={() => go(index + 1)}
            >
              <ChevronRight aria-hidden />
            </Button>
          </div>
        )}
      </div>
      {invoices.isError ? (
        <ErrorState
          message={errorMessage(invoices.error)}
          onRetry={() => void invoices.refetch()}
        />
      ) : !invoice ? (
        <Skeleton className="h-48 w-full" />
      ) : (
        <div className="space-y-2">
          <p className="text-sm font-medium" aria-live="polite">
            {when(invoice)} · {invoiceLabel(invoice.dueDate)}
          </p>
          <InvoicePanel
            key={invoice.closingDate}
            summary={invoice}
            payable={invoice.closingDate <= currentClosing}
            onOpen={forms.open}
          />
        </div>
      )}
    </section>
  );
}

interface Filters {
  status: 'active' | 'canceled' | null;
  categoryId: string | null;
  from: string;
  to: string;
  minCents: number | null;
  maxCents: number | null;
  q: string;
}

const EMPTY_FILTERS: Filters = {
  status: null,
  categoryId: null,
  from: '',
  to: '',
  minCents: null,
  maxCents: null,
  q: '',
};

function Purchases({ cardId }: { cardId: string }) {
  const forms = useFinanceForms();
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const q = useDebouncedValue(filters.q.trim());
  const invalidRange =
    filters.minCents !== null && filters.maxCents !== null && filters.minCents > filters.maxCents;
  const invalidPeriod = Boolean(filters.from && filters.to && filters.from > filters.to);
  const query = usePurchases({
    cardId,
    status: filters.status ?? undefined,
    categoryId: filters.categoryId ?? undefined,
    from: invalidPeriod ? undefined : filters.from || undefined,
    to: invalidPeriod ? undefined : filters.to || undefined,
    minCents: invalidRange ? undefined : (filters.minCents ?? undefined),
    maxCents: invalidRange ? undefined : (filters.maxCents ?? undefined),
    q: q || undefined,
    page,
    pageSize: 20,
  });
  const set = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };
  const hasFilters = JSON.stringify(filters) !== JSON.stringify(EMPTY_FILTERS);
  const hasPanelFilters = JSON.stringify({ ...filters, q: '' }) !== JSON.stringify(EMPTY_FILTERS);

  const columns: DataColumn<Purchase>[] = [
    { id: 'date', header: 'Data', className: 'w-28', cell: (row) => formatDate(row.date) },
    { id: 'description', header: 'Descrição', cell: (row) => <Description purchase={row} /> },
    { id: 'installments', header: 'Parcelas', cell: (row) => <Progress purchase={row} /> },
    {
      id: 'amount',
      header: 'Valor',
      align: 'right',
      cell: (row) => <Amount purchase={row} />,
    },
  ];

  return (
    <section aria-labelledby="purchases-title" className="space-y-4">
      <h2 id="purchases-title" className="text-lg font-semibold">
        Compras
      </h2>
      <FilterPanel
        label="Filtros de compras"
        active={hasPanelFilters}
        search={
          <div className="relative">
            <Search
              aria-hidden
              className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              placeholder="Pesquisar na descrição e observações"
              aria-label="Pesquisar compras"
              className="pl-9"
              value={filters.q}
              onChange={(event) => set('q', event.target.value)}
            />
          </div>
        }
      >
        <Select
          value={filters.status ?? ALL}
          onValueChange={(value) =>
            set('status', value === ALL ? null : (value as Filters['status']))
          }
        >
          <SelectTrigger aria-label="Situação" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todas as situações</SelectItem>
            <SelectItem value="active">Ativas</SelectItem>
            <SelectItem value="canceled">Canceladas</SelectItem>
          </SelectContent>
        </Select>
        <CategorySelect
          aria-label="Categoria"
          noneLabel="Todas as categorias"
          type="expense"
          value={filters.categoryId}
          onChange={(value) => set('categoryId', value || null)}
        />
        <div className="grid grid-cols-2 gap-2">
          <Input
            type="date"
            aria-label="Compras a partir de"
            value={filters.from}
            onChange={(event) => set('from', event.target.value)}
          />
          <Input
            type="date"
            aria-label="Compras até"
            aria-invalid={invalidPeriod}
            value={filters.to}
            onChange={(event) => set('to', event.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <MoneyInput
            aria-label="Valor mínimo"
            placeholder="Mín. R$"
            value={filters.minCents}
            onValueChange={(value) => set('minCents', value)}
          />
          <MoneyInput
            aria-label="Valor máximo"
            placeholder="Máx. R$"
            aria-invalid={invalidRange}
            value={filters.maxCents}
            onValueChange={(value) => set('maxCents', value)}
          />
        </div>
      </FilterPanel>
      {(hasFilters || invalidRange || invalidPeriod) && (
        <div className="flex flex-wrap items-center gap-3">
          {invalidRange && (
            <p role="alert" className="text-sm font-medium text-destructive">
              O valor mínimo deve ser menor que o máximo.
            </p>
          )}
          {invalidPeriod && (
            <p role="alert" className="text-sm font-medium text-destructive">
              A data inicial deve ser anterior à final.
            </p>
          )}
          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setFilters(EMPTY_FILTERS);
                setPage(1);
              }}
            >
              <FilterX aria-hidden />
              Limpar filtros
            </Button>
          )}
        </div>
      )}
      {query.isError ? (
        <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : (
        <DataTable
          caption="Compras no cartão"
          columns={columns}
          rows={query.data?.items ?? []}
          getRowId={(row) => row.id}
          isLoading={query.isLoading}
          onRowClick={(row) => forms.open({ kind: 'purchase-detail', id: row.id })}
          renderMobileItem={(row) => (
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Description purchase={row} />
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatDate(row.date)} · <Progress purchase={row} />
                </p>
              </div>
              <Amount purchase={row} />
            </div>
          )}
          empty={
            <EmptyState
              icon={ShoppingBag}
              title={hasFilters ? 'Nada encontrado' : 'Nenhuma compra neste cartão'}
              description={
                hasFilters
                  ? 'Ajuste ou limpe os filtros para ver outras compras.'
                  : 'Registre compras à vista ou parceladas: as parcelas vão para as faturas certas sozinhas.'
              }
              action={
                !hasFilters && (
                  <Button onClick={() => forms.open({ kind: 'purchase-form', draft: { cardId } })}>
                    <ShoppingBag aria-hidden />
                    Registrar compra
                  </Button>
                )
              }
            />
          }
          footer={
            query.data && query.data.total > 0 ? (
              <Pagination
                page={page}
                pageSize={query.data.pageSize}
                total={query.data.total}
                onPageChange={setPage}
              />
            ) : null
          }
        />
      )}
    </section>
  );
}

function Description({ purchase }: { purchase: Purchase }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <CategoryIcon icon={purchase.category.icon} color={purchase.category.color} size="sm" />
      <div className="min-w-0">
        <span
          className={
            purchase.status === 'canceled' ? 'block truncate line-through' : 'block truncate'
          }
        >
          {purchase.description}
        </span>
        <span className="block text-xs text-muted-foreground">
          {[purchase.category.parentName, purchase.category.name].filter(Boolean).join(' › ')}
        </span>
        {purchase.person && (
          <span className="block text-xs font-medium">Responsável: {purchase.person.name}</span>
        )}
      </div>
    </div>
  );
}

function Progress({ purchase }: { purchase: Purchase }) {
  if (purchase.status === 'canceled') return <StatusBadge status="canceled" />;
  if (purchase.installmentsCount === 1) {
    return <span>À vista{purchase.settledCount === 1 && ' · paga'}</span>;
  }
  return (
    <span>
      {purchase.settledCount}/{purchase.installmentsCount} pagas
    </span>
  );
}

function Amount({ purchase }: { purchase: Purchase }) {
  return (
    <div className="text-right">
      <MoneyValue
        cents={purchase.totalCents}
        tone={purchase.status === 'canceled' ? 'neutral' : 'expense'}
        className="block font-medium"
      />
      {purchase.status === 'active' && purchase.remainingCents > 0 && (
        <span className="text-xs text-muted-foreground">
          Falta <MoneyValue cents={purchase.remainingCents} />
        </span>
      )}
    </div>
  );
}
