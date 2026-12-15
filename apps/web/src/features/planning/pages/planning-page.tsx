import {
  type Budget,
  type BudgetKind,
  type CategoryRef,
  currentYearMonth,
  DEFAULT_TIMEZONE,
  formatBRL,
  type YearMonth,
  yearMonthKey,
} from '@opelaris/shared';
import {
  CalendarRange,
  Copy,
  EllipsisVertical,
  History,
  ListChecks,
  Pencil,
  Plus,
  Target,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { CategoryIcon } from '@/components/data/category-icon';
import { KpiCard } from '@/components/data/kpi-card';
import { PeriodPicker } from '@/components/data/period-picker';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { PageHeader } from '@/components/layout/page-header';
import { BudgetProgress } from '@/components/money/budget-progress';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { ConfirmDialog } from '@/features/finance/components/confirm-dialog';
import { HistoryList } from '@/features/finance/components/history-list';
import { SideSheet } from '@/features/finance/components/side-sheet';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { formatYearMonth } from '@/lib/format-period';
import { ApiError } from '@/lib/http';
import { useBudgetMonth, useCopyBudgets, useDeleteBudget } from '../api/planning-api';
import { BudgetFormDialog } from '../components/budget-form-dialog';
import { BudgetRepeatDialog } from '../components/budget-repeat-dialog';
import { CategoryEntriesSheet } from '../components/category-entries-sheet';

type Dialog =
  | { kind: 'create'; budgetKind: BudgetKind }
  | { kind: 'edit' | 'delete' | 'history'; budget: Budget }
  | null;

const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Não foi possível concluir.';

/**
 * Planejamento mensal (LR011): limites de despesa e metas de receita por categoria,
 * com indicadores e alertas calculados pela API (RF104–RF111, RF134).
 */
export default function PlanningPage() {
  useDocumentTitle('Planejamento');
  const [period, setPeriod] = useState<YearMonth>(() => currentYearMonth(DEFAULT_TIMEZONE));
  const [dialog, setDialog] = useState<Dialog>(null);
  const [repeating, setRepeating] = useState<Budget | null>(null);
  const [entries, setEntries] = useState<CategoryRef | null>(null);
  const month = yearMonthKey(period);
  const monthLabel = formatYearMonth(period);
  const budgets = useBudgetMonth(month);
  const copy = useCopyBudgets();
  const remove = useDeleteBudget();
  const data = budgets.data?.month === month ? budgets.data : undefined;

  const copyPrevious = () =>
    copy.mutate(month, {
      onSuccess: ({ created, skipped }) => {
        if (created === 0) toast.info('Nada para copiar: este mês já tem todos esses valores.');
        else
          toast.success(
            [
              created === 1 ? '1 item copiado.' : `${created} itens copiados.`,
              skipped > 0 && `${skipped} já existia(m) ou é de categoria arquivada e não mudou.`,
            ]
              .filter(Boolean)
              .join(' '),
          );
      },
      onError: (error) => toast.error(errorMessage(error)),
    });

  const confirmDelete = (budget: Budget) =>
    remove.mutate(budget.id, {
      onSuccess: () => {
        toast.success(budget.kind === 'expense_limit' ? 'Limite excluído.' : 'Meta excluída.');
        setDialog(null);
      },
      onError: (error) => toast.error(errorMessage(error)),
    });

  const renderBudget = (budget: Budget) => {
    const isLimit = budget.kind === 'expense_limit';
    const label = budget.category.parentName
      ? `${budget.category.parentName} › ${budget.category.name}`
      : budget.category.name;
    return (
      <li key={budget.id} className="flex gap-3 rounded-xl border bg-card p-4">
        <CategoryIcon icon={budget.category.icon} color={budget.category.color} />
        <div className="min-w-0 flex-1 space-y-1">
          {isLimit ? (
            <BudgetProgress
              kind="expense_limit"
              status={budget.status}
              label={label}
              percent={budget.percent}
              plannedCents={budget.amountCents}
              actualCents={budget.usedCents}
              expectedCents={budget.committedCents}
              balanceCents={budget.remainingCents}
            />
          ) : (
            <BudgetProgress
              kind="income_goal"
              status={budget.status}
              label={label}
              percent={budget.percent}
              plannedCents={budget.amountCents}
              actualCents={budget.receivedCents}
              expectedCents={budget.forecastCents}
              balanceCents={budget.missingCents}
            />
          )}
          {(budget.description || budget.includesSubcategories || budget.coveredByParent) && (
            <p className="text-sm text-muted-foreground">
              {[
                budget.description,
                budget.includesSubcategories && 'Inclui as subcategorias.',
                budget.coveredByParent &&
                  `Já contido no valor de ${budget.category.parentName}; não soma de novo no total.`,
              ]
                .filter(Boolean)
                .join(' ')}
            </p>
          )}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Ações ${isLimit ? 'do limite' : 'da meta'} de ${budget.category.name}`}
            >
              <EllipsisVertical />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setEntries(budget.category)}>
              <ListChecks aria-hidden />
              Ver lançamentos
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setDialog({ kind: 'edit', budget })}>
              <Pencil aria-hidden />
              Alterar valor
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setRepeating(budget)}>
              <CalendarRange aria-hidden />
              Repetir nos próximos meses
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setDialog({ kind: 'history', budget })}>
              <History aria-hidden />
              Histórico
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => setDialog({ kind: 'delete', budget })}
            >
              <Trash2 aria-hidden />
              Excluir
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </li>
    );
  };

  const section = (kind: BudgetKind, items: Budget[]) => {
    const isLimit = kind === 'expense_limit';
    const headingId = `${kind}-heading`;
    return (
      <section className="space-y-3" aria-labelledby={headingId}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id={headingId} className="text-lg font-semibold">
            {isLimit ? 'Limites de despesa' : 'Metas de receita'}
          </h2>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setDialog({ kind: 'create', budgetKind: kind })}
          >
            <Plus aria-hidden />
            {isLimit ? 'Novo limite' : 'Nova meta'}
          </Button>
        </div>
        {items.length === 0 ? (
          <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
            {isLimit
              ? 'Nenhum limite neste mês. Defina quanto quer gastar em cada categoria.'
              : 'Nenhuma meta neste mês. Defina quanto espera receber em cada categoria.'}
          </p>
        ) : (
          <ul className="space-y-3">{items.map(renderBudget)}</ul>
        )}
      </section>
    );
  };

  const isEmpty = data && data.expenseLimits.length === 0 && data.incomeGoals.length === 0;
  const editing = dialog?.kind === 'edit' ? dialog.budget : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Planejamento"
        description="Limites de gastos e metas de receita do mês. Os avisos não bloqueiam nenhuma despesa."
        actions={
          <>
            <PeriodPicker value={period} onChange={setPeriod} />
            {data && data.previousMonthCount > 0 && (
              <Button variant="outline" onClick={copyPrevious} disabled={copy.isPending}>
                <Copy aria-hidden />
                Copiar do mês anterior
              </Button>
            )}
          </>
        }
      />

      {budgets.isError ? (
        <ErrorState
          message={errorMessage(budgets.error)}
          onRetry={() => void budgets.refetch()}
          isRetrying={budgets.isFetching}
        />
      ) : !data ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      ) : (
        <>
          {isEmpty ? (
            <EmptyState
              icon={Target}
              title={`Nada planejado para ${monthLabel.toLowerCase()}`}
              description="Defina limites para as despesas e metas para as receitas. Você pode repetir os valores nos meses seguintes."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button
                    onClick={() => setDialog({ kind: 'create', budgetKind: 'expense_limit' })}
                  >
                    <Plus aria-hidden />
                    Novo limite
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setDialog({ kind: 'create', budgetKind: 'income_goal' })}
                  >
                    <Plus aria-hidden />
                    Nova meta
                  </Button>
                </div>
              }
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {data.expenseLimits.length > 0 && (
                <>
                  <KpiCard label="Limites do mês" valueCents={data.totals.expense.plannedCents} />
                  <KpiCard
                    label="Utilizado"
                    valueCents={data.totals.expense.usedCents}
                    hint={`Comprometido: ${formatBRL(data.totals.expense.committedCents)}`}
                  />
                  <KpiCard
                    label="Restante"
                    valueCents={data.totals.expense.remainingCents}
                    hint="Limite − utilizado − comprometido."
                  />
                </>
              )}
              {data.incomeGoals.length > 0 && (
                <KpiCard
                  label="Recebido das metas"
                  valueCents={data.totals.income.receivedCents}
                  hint={`Meta: ${formatBRL(data.totals.income.plannedCents)} · Falta: ${formatBRL(Math.max(data.totals.income.missingCents, 0))}`}
                />
              )}
            </div>
          )}
          {!isEmpty && (
            <>
              {section('expense_limit', data.expenseLimits)}
              {section('income_goal', data.incomeGoals)}
            </>
          )}
        </>
      )}

      <BudgetFormDialog
        open={dialog?.kind === 'create' || dialog?.kind === 'edit'}
        onOpenChange={(open) => !open && setDialog(null)}
        kind={dialog?.kind === 'create' ? dialog.budgetKind : (editing?.kind ?? 'expense_limit')}
        month={month}
        budget={editing}
      />
      <BudgetRepeatDialog budget={repeating} onOpenChange={(open) => !open && setRepeating(null)} />
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setDialog(null)}
          title={dialog.budget.kind === 'expense_limit' ? 'Excluir limite?' : 'Excluir meta?'}
          description={`O valor de ${dialog.budget.category.name} em ${monthLabel.toLowerCase()} será removido. Os lançamentos não mudam.`}
          confirmLabel="Excluir"
          destructive
          pending={remove.isPending}
          onConfirm={() => confirmDelete(dialog.budget)}
        />
      )}
      {dialog?.kind === 'history' && (
        <SideSheet
          title={`Histórico — ${dialog.budget.category.name}`}
          onClose={() => setDialog(null)}
        >
          <HistoryList kind="budgets" entityId={dialog.budget.id} />
        </SideSheet>
      )}
      <CategoryEntriesSheet
        category={entries}
        month={month}
        monthLabel={monthLabel}
        onClose={() => setEntries(null)}
      />
    </div>
  );
}
