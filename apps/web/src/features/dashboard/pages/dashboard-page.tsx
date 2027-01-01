import {
  currentYearMonth,
  type DashboardStatus,
  DEFAULT_TIMEZONE,
  formatBRL,
  parseYearMonth,
  shiftYearMonth,
  type YearMonth,
  yearMonthKey,
} from '@opelaris/shared';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChartPie,
  ChevronDown,
  CreditCard,
  FilterX,
  Landmark,
  Scale,
  SlidersHorizontal,
  Target,
  Wallet,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { BalanceChart } from '@/components/charts/balance-chart';
import { CategoryDonut } from '@/components/charts/category-donut';
import { IncomeExpenseChart } from '@/components/charts/income-expense-chart';
import { KpiCard } from '@/components/data/kpi-card';
import { PeriodPicker } from '@/components/data/period-picker';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { PageHeader } from '@/components/layout/page-header';
import { BudgetProgress } from '@/components/money/budget-progress';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useAccounts, useCategories } from '@/features/finance/api/finance-api';
import { useFinanceForms } from '@/features/finance/components/finance-forms-context';
import {
  AccountSelect,
  CardSelect,
  CategorySelect,
} from '@/features/finance/components/finance-selects';
import { useBudgetMonth, useCategoryAnalysis } from '@/features/planning/api/planning-api';
import {
  categorySlices,
  COMPARE_LABELS,
  type CompareOption,
} from '@/features/planning/lib/planning-format';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { categoryLabel } from '@/lib/category-label';
import { cn } from '@/lib/cn';
import { formatYearMonth, shortMonthLabel } from '@/lib/format-period';
import { ApiError } from '@/lib/http';
import { useDashboardSummary, useEvolution } from '../api/dashboard-api';
import { type FactsDrill, FactsSheet } from '../components/facts-sheet';
import { ForecastPanel } from '../components/forecast-panel';
import { RecentList } from '../components/recent-list';
import { UpcomingList } from '../components/upcoming-list';
import { compareText, donutValues } from '../lib/dashboard-format';

const STATUS_LABELS: Record<DashboardStatus, string> = {
  all: 'Tudo',
  realized: 'Realizado',
  forecast: 'Previsto',
};

interface Filters {
  accountId: string | null;
  cardId: string | null;
  categoryId: string | null;
  status: DashboardStatus;
}

const NO_FILTERS: Filters = { accountId: null, cardId: null, categoryId: null, status: 'all' };

const compareMonthFor = (period: YearMonth, option: CompareOption) =>
  option === 'none'
    ? undefined
    : yearMonthKey(shiftYearMonth(period, option === 'previous' ? -1 : -12));

const monthName = (key: string) => {
  const parsed = parseYearMonth(key);
  return parsed ? formatYearMonth(parsed).toLowerCase() : key;
};

const shortMonth = (key: string) => {
  const parsed = parseYearMonth(key);
  return parsed ? `${shortMonthLabel(parsed.month)}/${String(parsed.year).slice(2)}` : key;
};

/**
 * Início = dashboard (LR006): o que tenho, recebi e gastei; o que vence; para onde vai o
 * dinheiro; e para onde o saldo caminha. Realizado e previsto sempre separados (RF059).
 */
export default function DashboardPage() {
  useDocumentTitle('Início');
  const forms = useFinanceForms();
  const [period, setPeriod] = useState<YearMonth>(() => currentYearMonth(DEFAULT_TIMEZONE));
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [compare, setCompare] = useState<CompareOption>('previous');
  const [drill, setDrill] = useState<FactsDrill | null>(null);
  const [bySubcategory, setBySubcategory] = useState(false);
  /** No celular os filtros ficam recolhidos: os números vêm primeiro. */
  const [filtersOpen, setFiltersOpen] = useState(false);
  const accounts = useAccounts();
  const categories = useCategories();

  const month = yearMonthKey(period);
  const monthLabel = formatYearMonth(period);
  const compareMonth = compareMonthFor(period, compare);
  const scope = {
    ...(filters.accountId ? { accountId: filters.accountId } : {}),
    ...(filters.cardId ? { cardId: filters.cardId } : {}),
    ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
  };
  const summary = useDashboardSummary({
    month,
    ...(compareMonth ? { compareMonth } : {}),
    ...scope,
    status: filters.status,
  });
  const evolution = useEvolution({ month, months: 6, ...scope });
  const analysis = useCategoryAnalysis({
    month,
    type: 'expense',
    ...(filters.accountId ? { accountId: filters.accountId } : {}),
    ...(filters.cardId ? { cardId: filters.cardId } : {}),
    status: filters.status === 'forecast' ? 'forecast' : 'realized',
  });
  const budgets = useBudgetMonth(month);

  const hasFilters =
    filters.accountId !== null ||
    filters.cardId !== null ||
    filters.categoryId !== null ||
    filters.status !== 'all';
  const filterText = [
    filters.accountId && 'conta filtrada',
    filters.cardId && 'cartão filtrado',
    filters.categoryId && 'categoria filtrada',
  ]
    .filter(Boolean)
    .join(', ');

  const order = useMemo(
    () =>
      (categories.data ?? [])
        .filter((item) => item.type === 'expense')
        .flatMap((item) => [item.id, ...item.children.map((child) => child.id)]),
    [categories.data],
  );

  if (accounts.data && accounts.data.items.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title="Início" description="Seu norte financeiro." />
        <EmptyState
          icon={Landmark}
          title="Comece pela sua primeira conta"
          description="Cadastre suas contas (corrente, poupança, carteira) com o saldo de hoje. Depois registre receitas e despesas e o painel se monta sozinho."
          action={
            <Button asChild>
              <Link to="/contas">Cadastrar conta</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const data = summary.data;
  const status = filters.status;
  const flowValue = (flow: { realizedCents: number; forecastCents: number }) =>
    status === 'forecast' ? flow.forecastCents : flow.realizedCents;
  const flowHint = (flow: {
    realizedCents: number;
    forecastCents: number;
    compareRealizedCents: number | null;
  }) =>
    [
      status === 'all' && flow.forecastCents !== 0 && `Previsto: ${formatBRL(flow.forecastCents)}`,
      status !== 'forecast' &&
        data?.compareMonth &&
        compareText(flow.realizedCents, flow.compareRealizedCents, monthName(data.compareMonth)),
    ]
      .filter(Boolean)
      .join(' · ');
  const drillFlow = (type: 'income' | 'expense') => () =>
    setDrill({
      title: type === 'income' ? 'Receitas do mês' : 'Despesas do mês',
      description: `${monthLabel}${filterText ? ` · ${filterText}` : ''} · ${STATUS_LABELS[status].toLowerCase()}.`,
      query: { month, type, ...scope, status },
    });

  const donutItems = donutValues(analysis.data?.items ?? [], {
    forecast: filters.status === 'forecast',
    bySubcategory,
    categoryId: filters.categoryId,
  });
  const slices = categorySlices(donutItems, order);
  const categoryNames = new Map(
    (analysis.data?.items ?? []).flatMap((item) => [
      [item.category.id, item.category.name] as const,
      ...item.children.map((child) => [child.category.id, child.category.name] as const),
    ]),
  );

  const limits = [...(budgets.data?.expenseLimits ?? [])]
    .filter((limit) => !limit.coveredByParent)
    .sort((a, b) => b.percent - a.percent)
    .slice(0, 4);
  const goals = (budgets.data?.incomeGoals ?? []).slice(0, 2);

  const kpiFlowLabel = (base: string) =>
    status === 'forecast'
      ? `${base} previstas`
      : status === 'realized'
        ? `${base} realizadas`
        : base;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Início"
        description="Seu norte financeiro: o que você tem, o que vence e para onde o saldo vai."
        actions={<PeriodPicker value={period} onChange={setPeriod} />}
      />

      {/* Filtros (RF052) e comparação (RF055) */}
      <Button
        variant="outline"
        className="w-full justify-between sm:hidden"
        aria-expanded={filtersOpen}
        aria-controls="dash-filters"
        onClick={() => setFiltersOpen(!filtersOpen)}
      >
        <span className="inline-flex items-center gap-2">
          <SlidersHorizontal aria-hidden />
          {hasFilters ? 'Filtros ativos' : 'Filtrar e comparar'}
        </span>
        <ChevronDown
          aria-hidden
          className={cn('transition-transform', filtersOpen && 'rotate-180')}
        />
      </Button>
      <section
        id="dash-filters"
        aria-label="Filtros do painel"
        className={cn('flex-wrap items-end gap-3 sm:flex', filtersOpen ? 'flex' : 'hidden')}
      >
        <div className="grid w-full gap-1.5 sm:w-48">
          <Label htmlFor="dash-account">Conta</Label>
          <AccountSelect
            id="dash-account"
            value={filters.accountId}
            noneLabel="Todas as contas"
            onChange={(value) =>
              setFilters((current) => ({ ...current, accountId: value || null, cardId: null }))
            }
          />
        </div>
        <div className="grid w-full gap-1.5 sm:w-48">
          <Label htmlFor="dash-card">Cartão</Label>
          <CardSelect
            id="dash-card"
            value={filters.cardId}
            noneLabel="Todos os cartões"
            onChange={(value) =>
              setFilters((current) => ({ ...current, cardId: value || null, accountId: null }))
            }
          />
        </div>
        <div className="grid w-full gap-1.5 sm:w-52">
          <Label htmlFor="dash-category">Categoria</Label>
          <CategorySelect
            id="dash-category"
            type="expense"
            value={filters.categoryId}
            noneLabel="Todas as categorias"
            onChange={(value) =>
              setFilters((current) => ({ ...current, categoryId: value || null }))
            }
          />
        </div>
        <div className="grid gap-1.5">
          <span className="text-sm font-medium" id="dash-status">
            Situação
          </span>
          <ToggleGroup
            type="single"
            variant="outline"
            value={filters.status}
            onValueChange={(value) =>
              value && setFilters((current) => ({ ...current, status: value as DashboardStatus }))
            }
            aria-labelledby="dash-status"
          >
            {(Object.keys(STATUS_LABELS) as DashboardStatus[]).map((option) => (
              <ToggleGroupItem key={option} value={option}>
                {STATUS_LABELS[option]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <div className="grid w-full gap-1.5 sm:w-56">
          <Label htmlFor="dash-compare">Comparar com</Label>
          <Select value={compare} onValueChange={(value) => setCompare(value as CompareOption)}>
            <SelectTrigger id="dash-compare" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(COMPARE_LABELS) as CompareOption[]).map((option) => (
                <SelectItem key={option} value={option}>
                  {COMPARE_LABELS[option]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {hasFilters && (
          <Button variant="ghost" onClick={() => setFilters(NO_FILTERS)}>
            <FilterX aria-hidden />
            Limpar filtros
          </Button>
        )}
      </section>

      {summary.isError ? (
        <ErrorState
          message={
            summary.error instanceof ApiError
              ? summary.error.message
              : 'Verifique sua conexão e tente novamente.'
          }
          onRetry={() => void summary.refetch()}
          isRetrying={summary.isFetching}
        />
      ) : (
        <>
          {/* Camada 1: quanto tenho, recebi, gastei e o resultado (RF050, RF051) */}
          <section
            aria-label="Indicadores do mês"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <KpiCard
              label="Saldo atual"
              icon={Wallet}
              valueCents={data?.balanceCents}
              hint={filters.accountId ? 'Saldo de hoje da conta.' : 'Todas as contas ativas, hoje.'}
              to="/contas"
              isLoading={!data}
            />
            <KpiCard
              onClick={drillFlow('income')}
              label={kpiFlowLabel('Receitas')}
              icon={ArrowDownLeft}
              valueCents={data ? flowValue(data.income) : undefined}
              hint={data ? flowHint(data.income) || 'Toque para ver os lançamentos.' : null}
              isLoading={!data}
            />
            <KpiCard
              onClick={drillFlow('expense')}
              label={kpiFlowLabel('Despesas')}
              icon={ArrowUpRight}
              valueCents={data ? flowValue(data.expense) : undefined}
              hint={data ? flowHint(data.expense) || 'Toque para ver os lançamentos.' : null}
              isLoading={!data}
            />
            <KpiCard
              label="Resultado do mês"
              icon={Scale}
              tone="auto"
              valueCents={
                data
                  ? status === 'forecast'
                    ? data.result.projectedCents - data.result.realizedCents
                    : data.result.realizedCents
                  : undefined
              }
              hint={
                data && status === 'all'
                  ? `Projetado até o fim do mês: ${formatBRL(data.result.projectedCents)}`
                  : 'Receitas − despesas; transferências não contam.'
              }
              isLoading={!data}
            />
          </section>

          {/* Camada 2: a pagar, a receber, faturas e vencimentos (RF057) */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <section aria-label="Compromissos do mês" className="grid content-start gap-4">
              <KpiCard
                label="A pagar"
                icon={ArrowUpRight}
                valueCents={data?.payables.remainingCents}
                hint={data && obligationHint(data.payables, 'conta', 'contas')}
                isLoading={!data}
              />
              <KpiCard
                label="A receber"
                icon={ArrowDownLeft}
                valueCents={data?.receivables.remainingCents}
                hint={data && obligationHint(data.receivables, 'receita', 'receitas')}
                isLoading={!data}
              />
              <KpiCard
                label="Faturas abertas"
                icon={CreditCard}
                valueCents={data?.openInvoices.remainingCents}
                hint={data && obligationHint(data.openInvoices, 'fatura', 'faturas')}
                to="/cartoes"
                isLoading={!data}
              />
            </section>
            <UpcomingList {...(filters.accountId ? { accountId: filters.accountId } : {})} />
          </div>

          {/* Camada 3: categorias (RF053) e limites/metas (RF135) */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {!analysis.data ? (
              <Skeleton className="h-72 w-full rounded-xl" />
            ) : slices.length === 0 ? (
              <EmptyState
                icon={ChartPie}
                title="Nenhum gasto no mês"
                description="As despesas pagas e as parcelas de cartão aparecem aqui por categoria."
              />
            ) : (
              <CategoryDonut
                title={filters.status === 'forecast' ? 'Gastos previstos' : 'Gastos por categoria'}
                description={monthLabel}
                slices={slices}
                actions={
                  <ToggleGroup
                    type="single"
                    variant="outline"
                    size="sm"
                    value={bySubcategory ? 'sub' : 'root'}
                    onValueChange={(value) => value && setBySubcategory(value === 'sub')}
                    aria-label="Agrupar gastos por"
                  >
                    <ToggleGroupItem value="root">Categorias</ToggleGroupItem>
                    <ToggleGroupItem value="sub">Subcategorias</ToggleGroupItem>
                  </ToggleGroup>
                }
                onSelect={(slice) => {
                  const name = categoryNames.get(slice.id);
                  if (!name) return; // "Outras" reúne várias categorias.
                  setDrill({
                    title: name,
                    description: `${monthLabel}: lançamentos da categoria e subcategorias.`,
                    query: {
                      month,
                      type: 'expense',
                      categoryId: slice.id,
                      ...(filters.accountId ? { accountId: filters.accountId } : {}),
                      ...(filters.cardId ? { cardId: filters.cardId } : {}),
                      status: filters.status === 'forecast' ? 'forecast' : 'realized',
                    },
                  });
                }}
              />
            )}
            <section
              aria-labelledby="budgets-title"
              className="rounded-xl border bg-card p-5 shadow-xs"
            >
              <div className="mb-4 flex items-start justify-between gap-2">
                <div>
                  <h2 id="budgets-title" className="font-semibold">
                    Limites e metas
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {monthLabel}, considerando todas as contas e cartões.
                  </p>
                </div>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/planejamento">Planejamento</Link>
                </Button>
              </div>
              {!budgets.data ? (
                <Skeleton className="h-40 w-full" />
              ) : limits.length + goals.length === 0 ? (
                <EmptyState
                  icon={Target}
                  title="Sem limites ou metas no mês"
                  description="Defina quanto quer gastar por categoria ou quanto espera receber."
                  action={
                    <Button asChild variant="outline">
                      <Link to="/planejamento">Criar limite ou meta</Link>
                    </Button>
                  }
                />
              ) : (
                <ul className="space-y-4" aria-label="Limites e metas do mês">
                  {limits.map((limit) => (
                    <li key={limit.id}>
                      <BudgetProgress
                        kind="expense_limit"
                        status={limit.status}
                        label={categoryLabel(limit.category)}
                        percent={limit.percent}
                        plannedCents={limit.amountCents}
                        actualCents={limit.usedCents}
                        expectedCents={limit.committedCents}
                        balanceCents={limit.remainingCents}
                      />
                    </li>
                  ))}
                  {goals.map((goal) => (
                    <li key={goal.id}>
                      <BudgetProgress
                        kind="income_goal"
                        status={goal.status}
                        label={`Meta: ${categoryLabel(goal.category)}`}
                        percent={goal.percent}
                        plannedCents={goal.amountCents}
                        actualCents={goal.receivedCents}
                        expectedCents={goal.forecastCents}
                        balanceCents={goal.missingCents}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* Camada 4: evolução (RF054) e previsão (RF056) */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {!evolution.data ? (
              <>
                <Skeleton className="h-80 w-full rounded-xl" />
                <Skeleton className="h-80 w-full rounded-xl" />
              </>
            ) : (
              <>
                <IncomeExpenseChart
                  title="Receitas e despesas"
                  description="Realizado nos últimos 6 meses."
                  data={evolution.data.months.map((point) => ({
                    label: shortMonth(point.month),
                    incomeCents: point.incomeCents,
                    expenseCents: point.expenseCents,
                  }))}
                />
                <BalanceChart
                  title="Evolução do saldo"
                  description={
                    filters.cardId
                      ? 'Saldo das contas no fim de cada mês (o cartão não altera o saldo até a fatura ser paga).'
                      : 'Saldo das contas no fim de cada mês.'
                  }
                  points={evolution.data.months.flatMap((point) =>
                    point.endBalanceCents === null
                      ? []
                      : [
                          {
                            label: shortMonth(point.month),
                            balanceCents: point.endBalanceCents,
                            kind: 'actual' as const,
                          },
                        ],
                  )}
                />
              </>
            )}
          </div>

          <ForecastPanel {...(filters.accountId ? { accountId: filters.accountId } : {})} />

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <RecentList items={data?.recent} />
            <section
              aria-labelledby="shortcuts-title"
              className="rounded-xl border bg-card p-5 shadow-xs"
            >
              <h2 id="shortcuts-title" className="mb-3 font-semibold">
                Atalhos
              </h2>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
                <Button
                  variant="outline"
                  className="justify-start"
                  onClick={() =>
                    forms.open({ kind: 'transaction-form', draft: { type: 'expense' } })
                  }
                >
                  <ArrowUpRight aria-hidden />
                  Nova despesa
                </Button>
                <Button
                  variant="outline"
                  className="justify-start"
                  onClick={() =>
                    forms.open({ kind: 'transaction-form', draft: { type: 'income' } })
                  }
                >
                  <ArrowDownLeft aria-hidden />
                  Nova receita
                </Button>
                <Button
                  variant="outline"
                  className="justify-start"
                  onClick={() => forms.open({ kind: 'transfer-form', draft: {} })}
                >
                  <ArrowLeftRight aria-hidden />
                  Transferência
                </Button>
                <Button
                  variant="outline"
                  className="justify-start"
                  onClick={() => forms.open({ kind: 'purchase-form', draft: {} })}
                >
                  <CreditCard aria-hidden />
                  Compra no cartão
                </Button>
              </div>
            </section>
          </div>
        </>
      )}

      <FactsSheet drill={drill} onClose={() => setDrill(null)} />
    </div>
  );
}

function obligationHint(
  totals: { count: number; overdueCount: number },
  singular: string,
  plural: string,
): string {
  if (totals.count === 0) return `Nenhuma ${singular} pendente no mês.`;
  const base = `${totals.count} ${totals.count === 1 ? singular : plural}`;
  if (totals.overdueCount === 0) return `${base} no mês.`;
  return `${base}, ${totals.overdueCount} em atraso.`;
}
