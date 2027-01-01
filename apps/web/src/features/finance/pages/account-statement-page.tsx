import {
  currentYearMonth,
  DEFAULT_TIMEZONE,
  STATEMENT_KINDS,
  type StatementEntry,
  type StatementKind,
  type YearMonth,
} from '@opelaris/shared';
import { ArrowLeft, ReceiptText, Scale } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { CategoryIcon } from '@/components/data/category-icon';
import { type DataColumn, DataTable, Pagination } from '@/components/data/data-table';
import { PeriodPicker } from '@/components/data/period-picker';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { PageHeader } from '@/components/layout/page-header';
import { MoneyValue } from '@/components/money/money-value';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { categoryLabel } from '@/lib/category-label';
import { ApiError } from '@/lib/http';
import { useStatement } from '../api/finance-api';
import { AdjustmentDialog } from '../components/adjustment-dialog';
import { CategorySelect } from '../components/finance-selects';
import { PiggyBanksSection } from '../components/piggy-banks-section';
import { formatDate, monthRange } from '../lib/finance-format';

const KIND_LABELS: Record<StatementKind, string> = {
  income: 'Receitas',
  expense: 'Despesas',
  transfer: 'Transferências',
  adjustment: 'Ajustes',
  invoice_payment: 'Pagamentos de fatura',
};

const ALL = 'all';

/** Extrato da conta (RF018): filtros por período, categoria e tipo, com saldo após cada linha. */
export default function AccountStatementPage() {
  const { accountId = '' } = useParams();
  const [period, setPeriod] = useState<YearMonth>(() => currentYearMonth(DEFAULT_TIMEZONE));
  const [kind, setKind] = useState<StatementKind | typeof ALL>(ALL);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [adjusting, setAdjusting] = useState(false);

  const range = monthRange(period.year, period.month);
  const statement = useStatement(accountId, {
    ...range,
    kind: kind === ALL ? undefined : kind,
    categoryId: categoryId ?? undefined,
    page,
    pageSize: 50,
  });
  const account = statement.data?.account;
  useDocumentTitle(account ? `Extrato — ${account.name}` : 'Extrato');

  const resetPage =
    <T,>(setter: (value: T) => void) =>
    (value: T) => {
      setter(value);
      setPage(1);
    };

  const columns: DataColumn<StatementEntry>[] = [
    { id: 'date', header: 'Data', cell: (row) => formatDate(row.date), className: 'w-28' },
    { id: 'description', header: 'Descrição', cell: (row) => <EntryDescription entry={row} /> },
    {
      id: 'amount',
      header: 'Valor',
      align: 'right',
      cell: (row) => <MoneyValue cents={row.amountCents} tone="auto" />,
    },
    {
      id: 'balance',
      header: 'Saldo',
      align: 'right',
      cell: (row) => <MoneyValue cents={row.balanceAfterCents} className="text-muted-foreground" />,
    },
  ];

  if (statement.isError) {
    const notFound = statement.error instanceof ApiError && statement.error.status === 404;
    return (
      <div className="space-y-6">
        <BackLink />
        <ErrorState
          title={notFound ? 'Conta não encontrada' : undefined}
          message={
            statement.error instanceof ApiError ? statement.error.message : 'Tente novamente.'
          }
          onRetry={notFound ? undefined : () => void statement.refetch()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <BackLink />
      <PageHeader
        title={account?.name ?? 'Extrato'}
        description={
          account && (
            <>
              Saldo atual:{' '}
              <MoneyValue cents={account.balanceCents} className="font-medium text-foreground" />
              {account.savedCents > 0 && (
                <>
                  {' · '}Em cofrinhos: <MoneyValue cents={account.savedCents} />
                  {' · '}Disponível:{' '}
                  <MoneyValue
                    cents={account.availableCents}
                    className="font-medium text-foreground"
                  />
                </>
              )}
              {account.archived && ' · Conta arquivada'}
            </>
          )
        }
        actions={
          account &&
          !account.archived && (
            <Button variant="outline" onClick={() => setAdjusting(true)}>
              <Scale aria-hidden />
              Ajustar saldo
            </Button>
          )
        }
      />

      {account && <PiggyBanksSection account={account} />}

      <h2 className="text-lg font-semibold">Extrato</h2>
      <div className="flex flex-wrap items-center gap-2">
        <PeriodPicker value={period} onChange={resetPage(setPeriod)} className="w-full sm:w-auto" />
        <Select
          value={kind}
          onValueChange={(value) => {
            setKind(value as StatementKind);
            setCategoryId(null);
            setPage(1);
          }}
        >
          <SelectTrigger className="w-full sm:w-44" aria-label="Tipo de movimentação">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todos os tipos</SelectItem>
            {STATEMENT_KINDS.map((value) => (
              <SelectItem key={value} value={value}>
                {KIND_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {(kind === 'income' || kind === 'expense') && (
          <div className="w-full sm:w-56">
            <CategorySelect
              type={kind}
              value={categoryId}
              onChange={(value) => resetPage(setCategoryId)(value || null)}
              noneLabel="Todas as categorias"
              aria-label="Categoria"
            />
          </div>
        )}
        {categoryId && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setCategoryId(null);
              setPage(1);
            }}
          >
            Limpar categoria
          </Button>
        )}
      </div>

      {statement.data && (
        <dl className="grid gap-3 sm:grid-cols-2 lg:max-w-xl">
          <div className="rounded-xl border bg-card p-4">
            <dt className="text-sm text-muted-foreground">Saldo no início do período</dt>
            <dd className="text-lg font-semibold">
              <MoneyValue cents={statement.data.openingBalanceCents} />
            </dd>
          </div>
          <div className="rounded-xl border bg-card p-4">
            <dt className="text-sm text-muted-foreground">Saldo no fim do período</dt>
            <dd className="text-lg font-semibold">
              <MoneyValue cents={statement.data.closingBalanceCents} />
            </dd>
          </div>
        </dl>
      )}

      <DataTable
        caption="Extrato da conta"
        columns={columns}
        rows={statement.data?.items ?? []}
        getRowId={(row) => row.id}
        isLoading={statement.isLoading}
        renderMobileItem={(row) => (
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <EntryDescription entry={row} />
              <p className="text-xs text-muted-foreground">{formatDate(row.date)}</p>
            </div>
            <div className="text-right">
              <MoneyValue cents={row.amountCents} tone="auto" className="block" />
              <span className="text-xs text-muted-foreground">
                Saldo <MoneyValue cents={row.balanceAfterCents} />
              </span>
            </div>
          </div>
        )}
        empty={
          <EmptyState
            icon={ReceiptText}
            title="Nenhuma movimentação no período"
            description="Pagamentos, recebimentos, transferências e ajustes efetivados aparecem aqui."
          />
        }
        footer={
          statement.data && statement.data.total > statement.data.pageSize ? (
            <Pagination
              page={page}
              pageSize={statement.data.pageSize}
              total={statement.data.total}
              onPageChange={setPage}
            />
          ) : null
        }
      />
      {account && adjusting && (
        <AdjustmentDialog account={account} open onOpenChange={setAdjusting} />
      )}
    </div>
  );
}

function BackLink() {
  return (
    <Button asChild variant="ghost" size="sm" className="-ml-2">
      <Link to="/contas">
        <ArrowLeft aria-hidden />
        Contas
      </Link>
    </Button>
  );
}

function EntryDescription({ entry }: { entry: StatementEntry }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      {entry.category && (
        <CategoryIcon icon={entry.category.icon} color={entry.category.color} size="sm" />
      )}
      <div className="min-w-0">
        <span className="block truncate">{entry.description}</span>
        <span className="block text-xs text-muted-foreground">
          {entry.kind === 'transfer' && entry.counterpartAccount
            ? `${entry.amountCents < 0 ? 'Para' : 'De'} ${entry.counterpartAccount.name}`
            : entry.category
              ? categoryLabel(entry.category)
              : KIND_LABELS[entry.kind]}
        </span>
      </div>
    </div>
  );
}
