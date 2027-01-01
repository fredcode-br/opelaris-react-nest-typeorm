import {
  type CategoryType,
  currentYearMonth,
  DEFAULT_TIMEZONE,
  type Transaction,
  TRANSACTION_STATUS_FILTERS,
  type Transfer,
  TRANSFER_STATUSES,
  type TransferStatus,
  type YearMonth,
} from '@opelaris/shared';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  FilterX,
  Repeat,
  Search,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { CategoryIcon } from '@/components/data/category-icon';
import { type DataColumn, DataTable, Pagination } from '@/components/data/data-table';
import { FilterPanel } from '@/components/data/filter-panel';
import { PeriodPicker } from '@/components/data/period-picker';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { StatusBadge } from '@/components/feedback/status-badge';
import { PageHeader } from '@/components/layout/page-header';
import { MoneyInput } from '@/components/money/money-input';
import { MoneyValue } from '@/components/money/money-value';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { categoryLabel } from '@/lib/category-label';
import { ApiError } from '@/lib/http';
import { useTransactions, useTransfers } from '../api/finance-api';
import { useFinanceForms } from '../components/finance-forms-context';
import { AccountSelect, CategorySelect } from '../components/finance-selects';
import {
  formatDate,
  monthRange,
  TRANSFER_STATUS_LABELS,
  transactionStatus,
} from '../lib/finance-format';

const ALL = 'all';
const STATUS_LABELS: Record<(typeof TRANSACTION_STATUS_FILTERS)[number], string> = {
  pending: 'Pendentes',
  paid: 'Pagas',
  received: 'Recebidas',
  canceled: 'Canceladas',
  overdue: 'Atrasadas',
};
const SORT_LABELS = {
  'date:desc': 'Mais recentes',
  'date:asc': 'Mais antigas',
  'dueDate:asc': 'Vencimento mais próximo',
  'amount:desc': 'Maior valor',
  'amount:asc': 'Menor valor',
  'description:asc': 'Descrição (A–Z)',
} as const;
type SortKey = keyof typeof SORT_LABELS;

interface Filters {
  type: CategoryType | null;
  status: (typeof TRANSACTION_STATUS_FILTERS)[number] | null;
  accountId: string | null;
  categoryId: string | null;
  minCents: number | null;
  maxCents: number | null;
  q: string;
  sort: SortKey;
}

const EMPTY_FILTERS: Filters = {
  type: null,
  status: null,
  accountId: null,
  categoryId: null,
  minCents: null,
  maxCents: null,
  q: '',
  sort: 'date:desc',
};

const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Tente novamente.';

/** Movimentações: receitas, despesas (LR004) e transferências (LR005). */
export default function TransactionsPage() {
  useDocumentTitle('Movimentações');
  const forms = useFinanceForms();
  const [period, setPeriod] = useState<YearMonth>(() => currentYearMonth(DEFAULT_TIMEZONE));
  const [tab, setTab] = useState<'transactions' | 'transfers'>('transactions');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Movimentações"
        description="Receitas, despesas e transferências entre as suas contas."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link to="/recorrentes">
                <Repeat aria-hidden />
                Recorrentes
              </Link>
            </Button>
            <Button
              variant="outline"
              onClick={() => forms.open({ kind: 'transaction-form', draft: { type: 'income' } })}
            >
              <ArrowDownLeft aria-hidden />
              Receita
            </Button>
            <Button
              variant="outline"
              onClick={() => forms.open({ kind: 'transfer-form', draft: {} })}
            >
              <ArrowLeftRight aria-hidden />
              Transferência
            </Button>
            <Button
              onClick={() => forms.open({ kind: 'transaction-form', draft: { type: 'expense' } })}
            >
              <ArrowUpRight aria-hidden />
              Despesa
            </Button>
          </>
        }
      />
      <Tabs value={tab} onValueChange={(value) => setTab(value as typeof tab)}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList className="w-full sm:w-fit">
            <TabsTrigger value="transactions">Receitas e despesas</TabsTrigger>
            <TabsTrigger value="transfers">Transferências</TabsTrigger>
          </TabsList>
          <PeriodPicker value={period} onChange={setPeriod} className="w-full sm:w-auto" />
        </div>
        <TabsContent value="transactions" className="mt-4">
          <TransactionsTab period={period} />
        </TabsContent>
        <TabsContent value="transfers" className="mt-4">
          <TransfersTab period={period} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function TransactionsTab({ period }: { period: YearMonth }) {
  const forms = useFinanceForms();
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const q = useDebouncedValue(filters.q.trim());
  const [sort, order] = filters.sort.split(':') as ['date', 'desc'];
  const invalidRange =
    filters.minCents !== null && filters.maxCents !== null && filters.minCents > filters.maxCents;
  const query = useTransactions({
    ...monthRange(period.year, period.month),
    type: filters.type ?? undefined,
    status: filters.status ?? undefined,
    accountId: filters.accountId ?? undefined,
    categoryId: filters.categoryId ?? undefined,
    minCents: invalidRange ? undefined : (filters.minCents ?? undefined),
    maxCents: invalidRange ? undefined : (filters.maxCents ?? undefined),
    q: q || undefined,
    sort,
    order,
    page,
    pageSize: 20,
  });

  const set = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((current) => ({
      ...current,
      [key]: value,
      // Categoria depende do tipo.
      ...(key === 'type' ? { categoryId: null } : {}),
    }));
    setPage(1);
  };
  const hasFilters = JSON.stringify(filters) !== JSON.stringify(EMPTY_FILTERS);
  const hasPanelFilters = JSON.stringify({ ...filters, q: '' }) !== JSON.stringify(EMPTY_FILTERS);

  const columns: DataColumn<Transaction>[] = [
    { id: 'date', header: 'Data', className: 'w-28', cell: (row) => formatDate(row.date) },
    { id: 'description', header: 'Descrição', cell: (row) => <Description transaction={row} /> },
    { id: 'account', header: 'Conta', cell: (row) => row.account.name },
    {
      id: 'status',
      header: 'Situação',
      cell: (row) => <StatusBadge status={transactionStatus(row)} />,
    },
    {
      id: 'amount',
      header: 'Valor',
      align: 'right',
      cell: (row) => <Amount transaction={row} />,
    },
  ];

  return (
    <div className="space-y-4">
      <FilterPanel
        label="Filtros de lançamentos"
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
              aria-label="Pesquisar lançamentos"
              className="pl-9"
              value={filters.q}
              onChange={(event) => set('q', event.target.value)}
            />
          </div>
        }
      >
        <Select
          value={filters.type ?? ALL}
          onValueChange={(value) => set('type', value === ALL ? null : (value as CategoryType))}
        >
          <SelectTrigger aria-label="Tipo" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Receitas e despesas</SelectItem>
            <SelectItem value="income">Só receitas</SelectItem>
            <SelectItem value="expense">Só despesas</SelectItem>
          </SelectContent>
        </Select>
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
            {TRANSACTION_STATUS_FILTERS.map((status) => (
              <SelectItem key={status} value={status}>
                {STATUS_LABELS[status]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <AccountSelect
          aria-label="Conta"
          placeholder="Todas as contas"
          value={filters.accountId}
          onChange={(value) => set('accountId', value)}
        />
        {filters.type ? (
          <CategorySelect
            aria-label="Categoria"
            noneLabel="Todas as categorias"
            type={filters.type}
            value={filters.categoryId}
            onChange={(value) => set('categoryId', value || null)}
          />
        ) : (
          <p className="self-center text-xs text-muted-foreground">
            Escolha receitas ou despesas para filtrar por categoria.
          </p>
        )}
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
        <Select value={filters.sort} onValueChange={(value) => set('sort', value as SortKey)}>
          <SelectTrigger aria-label="Ordenar por" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(SORT_LABELS).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterPanel>
      {(hasFilters || invalidRange) && (
        <div className="flex flex-wrap items-center gap-3">
          {invalidRange && (
            <p role="alert" className="text-sm font-medium text-destructive">
              O valor mínimo deve ser menor que o máximo.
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
          caption="Receitas e despesas"
          columns={columns}
          rows={query.data?.items ?? []}
          getRowId={(row) => row.id}
          isLoading={query.isLoading}
          onRowClick={(row) => forms.open({ kind: 'transaction-detail', id: row.id })}
          renderMobileItem={(row) => (
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Description transaction={row} />
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {formatDate(row.date)} · {row.account.name}
                  <StatusBadge status={transactionStatus(row)} />
                </p>
              </div>
              <Amount transaction={row} />
            </div>
          )}
          empty={
            <EmptyState
              icon={ArrowLeftRight}
              title={hasFilters ? 'Nada encontrado' : 'Nenhum lançamento neste mês'}
              description={
                hasFilters
                  ? 'Ajuste ou limpe os filtros para ver outros lançamentos.'
                  : 'Registre receitas e despesas, pagas ou a pagar, para acompanhar o mês.'
              }
              action={
                !hasFilters && (
                  <Button
                    onClick={() =>
                      forms.open({ kind: 'transaction-form', draft: { type: 'expense' } })
                    }
                  >
                    <ArrowUpRight aria-hidden />
                    Registrar despesa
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
    </div>
  );
}

function Description({ transaction }: { transaction: Transaction }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <CategoryIcon icon={transaction.category.icon} color={transaction.category.color} size="sm" />
      <div className="min-w-0">
        <span
          className={
            transaction.status === 'canceled' ? 'block truncate line-through' : 'block truncate'
          }
        >
          {transaction.description}
          {transaction.installment &&
            ` (${transaction.installment.number}/${transaction.installment.count})`}
        </span>
        <span className="block text-xs text-muted-foreground">
          {categoryLabel(transaction.category)}
          {transaction.transferId && ' · Tarifa de transferência'}
          {transaction.cardId && ' · Compras no cartão'}
        </span>
      </div>
    </div>
  );
}

function Amount({ transaction }: { transaction: Transaction }) {
  return (
    <div className="text-right">
      <MoneyValue
        cents={transaction.amountCents}
        tone={
          transaction.status === 'canceled'
            ? 'neutral'
            : transaction.type === 'income'
              ? 'income'
              : 'expense'
        }
        className="block font-medium"
      />
      {transaction.status === 'pending' && transaction.settledCents > 0 && (
        <span className="text-xs text-muted-foreground">
          Falta <MoneyValue cents={transaction.remainingCents} />
        </span>
      )}
    </div>
  );
}

function TransfersTab({ period }: { period: YearMonth }) {
  const forms = useFinanceForms();
  const [accountId, setAccountId] = useState<string | null>(null);
  const [status, setStatus] = useState<TransferStatus | null>(null);
  const [page, setPage] = useState(1);
  const query = useTransfers({
    ...monthRange(period.year, period.month),
    accountId: accountId ?? undefined,
    status: status ?? undefined,
    page,
    pageSize: 20,
  });
  const hasFilters = Boolean(accountId || status);

  const columns: DataColumn<Transfer>[] = [
    { id: 'date', header: 'Data', className: 'w-28', cell: (row) => formatDate(row.date) },
    { id: 'route', header: 'Contas', cell: (row) => <Route transfer={row} /> },
    { id: 'description', header: 'Descrição', cell: (row) => row.description },
    {
      id: 'status',
      header: 'Situação',
      cell: (row) => (
        <Badge variant={row.status === 'completed' ? 'default' : 'secondary'}>
          {TRANSFER_STATUS_LABELS[row.status]}
        </Badge>
      ),
    },
    {
      id: 'amount',
      header: 'Valor',
      align: 'right',
      cell: (row) => <MoneyValue cents={row.amountCents} />,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-full sm:w-56">
          <AccountSelect
            aria-label="Conta"
            placeholder="Todas as contas"
            value={accountId}
            onChange={(value) => {
              setAccountId(value);
              setPage(1);
            }}
          />
        </div>
        <Select
          value={status ?? ALL}
          onValueChange={(value) => {
            setStatus(value === ALL ? null : (value as TransferStatus));
            setPage(1);
          }}
        >
          <SelectTrigger aria-label="Situação" className="w-full sm:w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todas as situações</SelectItem>
            {TRANSFER_STATUSES.map((value) => (
              <SelectItem key={value} value={value}>
                {TRANSFER_STATUS_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setAccountId(null);
              setStatus(null);
              setPage(1);
            }}
          >
            <FilterX aria-hidden />
            Limpar filtros
          </Button>
        )}
      </div>
      {query.isError ? (
        <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : (
        <DataTable
          caption="Transferências"
          columns={columns}
          rows={query.data?.items ?? []}
          getRowId={(row) => row.id}
          isLoading={query.isLoading}
          onRowClick={(row) => forms.open({ kind: 'transfer-detail', id: row.id })}
          renderMobileItem={(row) => (
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Route transfer={row} />
                <p className="text-xs text-muted-foreground">
                  {formatDate(row.date)} · {TRANSFER_STATUS_LABELS[row.status]}
                </p>
              </div>
              <MoneyValue cents={row.amountCents} className="font-medium" />
            </div>
          )}
          empty={
            <EmptyState
              icon={ArrowLeftRight}
              title={hasFilters ? 'Nada encontrado' : 'Nenhuma transferência neste mês'}
              description="Transferências movem dinheiro entre as suas contas, sem contar como receita ou despesa."
              action={
                !hasFilters && (
                  <Button onClick={() => forms.open({ kind: 'transfer-form', draft: {} })}>
                    <ArrowLeftRight aria-hidden />
                    Nova transferência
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
    </div>
  );
}

function Route({ transfer }: { transfer: Transfer }) {
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span className="truncate">{transfer.fromAccount.name}</span>
      <ArrowRight aria-label="para" className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="truncate">{transfer.toAccount.name}</span>
    </span>
  );
}
