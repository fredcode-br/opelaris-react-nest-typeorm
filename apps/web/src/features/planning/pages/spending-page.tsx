import {
  type CategoryAnalysisItem,
  type CategoryRef,
  type CategoryType,
  currentYearMonth,
  DEFAULT_TIMEZONE,
  formatBRL,
  shiftYearMonth,
  type YearMonth,
  yearMonthKey,
} from '@opelaris/shared';
import { ChartPie, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CategoryDonut } from '@/components/charts/category-donut';
import { CategoryIcon } from '@/components/data/category-icon';
import { KpiCard } from '@/components/data/kpi-card';
import { PeriodPicker } from '@/components/data/period-picker';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { PageHeader } from '@/components/layout/page-header';
import { MoneyValue } from '@/components/money/money-value';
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
import { useCategories } from '@/features/finance/api/finance-api';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { formatYearMonth } from '@/lib/format-period';
import { ApiError } from '@/lib/http';
import { useCategoryAnalysis } from '../api/planning-api';
import { CategoryEntriesSheet } from '../components/category-entries-sheet';
import {
  categorySlices,
  COMPARE_LABELS,
  type CompareOption,
  variationText,
} from '../lib/planning-format';

const compareMonthFor = (period: YearMonth, option: CompareOption) =>
  option === 'none'
    ? undefined
    : yearMonthKey(shiftYearMonth(period, option === 'previous' ? -1 : -12));

/**
 * Gastos (e receitas) por categoria e subcategoria (RF133, US014): realizado do mês,
 * previsto separado, comparação com outro período e detalhamento dos lançamentos.
 */
export default function SpendingPage() {
  useDocumentTitle('Gastos por categoria');
  const [period, setPeriod] = useState<YearMonth>(() => currentYearMonth(DEFAULT_TIMEZONE));
  const [type, setType] = useState<CategoryType>('expense');
  const [compare, setCompare] = useState<CompareOption>('previous');
  const [selected, setSelected] = useState<CategoryRef | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const month = yearMonthKey(period);
  const compareMonth = compareMonthFor(period, compare);
  const analysis = useCategoryAnalysis({ month, type, ...(compareMonth ? { compareMonth } : {}) });
  const categories = useCategories();
  const monthLabel = formatYearMonth(period);
  const isExpense = type === 'expense';

  const order = useMemo(
    () => (categories.data ?? []).filter((item) => item.type === type).map((item) => item.id),
    [categories.data, type],
  );
  const data = analysis.data;
  const items = data?.items ?? [];
  const slices = categorySlices(
    items.map((item) => ({
      id: item.category.id,
      label: item.category.name,
      valueCents: item.realizedCents,
    })),
    order,
  );

  const toggle = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const compareHint = data?.compareMonth
    ? variationText(data.totals.realizedCents, data.totals.compareRealizedCents)
    : null;

  const renderRow = (
    category: CategoryRef,
    realized: number,
    forecast: number,
    compared: number | null,
    child = false,
  ) => {
    const variation = variationText(realized, compared);
    return (
      <button
        type="button"
        onClick={() => setSelected(category)}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-md px-2 py-2 text-left max-sm:gap-2 max-sm:px-0 outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/70"
      >
        {!child && <CategoryIcon icon={category.icon} color={category.color} />}
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{category.name}</span>
          {(forecast !== 0 || variation) && (
            <span className="block text-sm text-muted-foreground">
              {[forecast !== 0 && `Previsto: ${formatBRL(forecast)}`, variation]
                .filter(Boolean)
                .join(' · ')}
            </span>
          )}
        </span>
        <MoneyValue cents={realized} className="font-medium" />
        <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      </button>
    );
  };

  const renderItem = (item: CategoryAnalysisItem) => {
    const isOpen = expanded.has(item.category.id);
    const hasChildren = item.children.length > 0;
    return (
      <li key={item.category.id} className="py-1">
        <div className="flex items-center gap-1">
          {renderRow(
            item.category,
            item.realizedCents,
            item.forecastCents,
            item.compareRealizedCents,
          )}
        </div>
        {hasChildren && (
          <div className="pl-12">
            <button
              type="button"
              onClick={() => toggle(item.category.id)}
              aria-expanded={isOpen}
              className="rounded-md px-2 py-1 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/70"
            >
              {isOpen ? 'Ocultar subcategorias' : `Ver subcategorias (${item.children.length})`}
            </button>
            {isOpen && (
              <ul aria-label={`Subcategorias de ${item.category.name}`}>
                {(item.directRealizedCents !== 0 || item.directForecastCents !== 0) && (
                  <li className="flex px-2 py-2 text-sm text-muted-foreground">
                    <span className="flex-1">Direto em {item.category.name}</span>
                    <MoneyValue cents={item.directRealizedCents} />
                  </li>
                )}
                {item.children.map((child) => (
                  <li key={child.category.id} className="flex">
                    {renderRow(
                      child.category,
                      child.realizedCents,
                      child.forecastCents,
                      child.compareRealizedCents,
                      true,
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gastos por categoria"
        description="Para onde o seu dinheiro está indo, sem contar transferências nem pagamento de fatura duas vezes."
        actions={<PeriodPicker value={period} onChange={setPeriod} />}
      />

      <div className="flex flex-wrap items-end gap-4">
        <ToggleGroup
          type="single"
          variant="outline"
          value={type}
          onValueChange={(value) => value && setType(value as CategoryType)}
          aria-label="Tipo"
        >
          <ToggleGroupItem value="expense">Despesas</ToggleGroupItem>
          <ToggleGroupItem value="income">Receitas</ToggleGroupItem>
        </ToggleGroup>
        <div className="grid w-full gap-1.5 sm:w-auto">
          <Label htmlFor="compare-select">Comparar com</Label>
          <Select value={compare} onValueChange={(value) => setCompare(value as CompareOption)}>
            <SelectTrigger id="compare-select" className="w-full sm:w-64">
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
      </div>

      {analysis.isError ? (
        <ErrorState
          message={
            analysis.error instanceof ApiError
              ? analysis.error.message
              : 'Verifique sua conexão e tente novamente.'
          }
          onRetry={() => void analysis.refetch()}
          isRetrying={analysis.isFetching}
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <KpiCard
              label={isExpense ? 'Gasto no mês' : 'Recebido no mês'}
              valueCents={data?.totals.realizedCents}
              hint={compareHint}
              isLoading={!data}
            />
            <KpiCard
              label={isExpense ? 'Ainda a pagar no mês' : 'Ainda a receber no mês'}
              valueCents={data?.totals.forecastCents}
              hint="Lançamentos pendentes com vencimento no mês."
              isLoading={!data}
            />
          </div>

          {!data ? (
            <Skeleton className="h-72 w-full rounded-xl" />
          ) : items.length === 0 ? (
            <EmptyState
              icon={ChartPie}
              title={isExpense ? 'Nenhum gasto neste mês' : 'Nenhuma receita neste mês'}
              description="Os lançamentos pagos, pendentes e as parcelas de cartão aparecem aqui por categoria."
            />
          ) : (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              {slices.length > 0 ? (
                <CategoryDonut
                  title={isExpense ? 'Gastos realizados' : 'Receitas realizadas'}
                  description={monthLabel}
                  slices={slices}
                  onSelect={(slice) => {
                    const item = items.find((entry) => entry.category.id === slice.id);
                    if (item) setSelected(item.category);
                  }}
                />
              ) : (
                <EmptyState
                  icon={ChartPie}
                  title="Nada realizado ainda"
                  description="Há apenas lançamentos previstos neste mês."
                />
              )}
              <section className="rounded-xl border bg-card p-4" aria-labelledby="by-category">
                <h2 id="by-category" className="mb-2 font-semibold">
                  Por categoria
                </h2>
                <ul className="divide-y">{items.map(renderItem)}</ul>
              </section>
            </div>
          )}
        </>
      )}

      <CategoryEntriesSheet
        category={selected}
        month={month}
        monthLabel={monthLabel}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}
