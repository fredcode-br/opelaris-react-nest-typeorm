import type { CategoryFact, CategoryRef } from '@opelaris/shared';
import { ChevronRight, ReceiptText } from 'lucide-react';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { StatusBadge } from '@/components/feedback/status-badge';
import { MoneyValue } from '@/components/money/money-value';
import { Skeleton } from '@/components/ui/skeleton';
import { useFinanceForms } from '@/features/finance/components/finance-forms-context';
import { SideSheet } from '@/features/finance/components/side-sheet';
import { formatDate } from '@/features/finance/lib/finance-format';
import { ApiError } from '@/lib/http';
import { useCategoryEntries } from '../api/planning-api';
import { FACT_SOURCE_LABELS } from '../lib/planning-format';

interface CategoryEntriesSheetProps {
  category: CategoryRef | null;
  month: string;
  monthLabel: string;
  onClose: () => void;
}

const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Verifique sua conexão e tente novamente.';

const factTitle = (fact: CategoryFact) =>
  fact.installmentNumber && fact.installmentsCount
    ? `${fact.description} (${fact.installmentNumber}/${fact.installmentsCount})`
    : fact.description;

/** Lançamentos que compõem o valor da categoria (e subcategorias) no mês. */
export function CategoryEntriesSheet({
  category,
  month,
  monthLabel,
  onClose,
}: CategoryEntriesSheetProps) {
  const entries = useCategoryEntries(category?.id ?? null, month);
  const forms = useFinanceForms();
  if (!category) return null;

  const openFact = (fact: CategoryFact) => {
    onClose();
    if (fact.transactionId) forms.open({ kind: 'transaction-detail', id: fact.transactionId });
    else if (fact.purchaseId) forms.open({ kind: 'purchase-detail', id: fact.purchaseId });
    else if (fact.invoiceId) forms.open({ kind: 'invoice-detail', id: fact.invoiceId });
  };

  const items = entries.data ?? [];
  return (
    <SideSheet
      title={category.parentName ? `${category.parentName} › ${category.name}` : category.name}
      description={`Lançamentos de ${monthLabel.toLowerCase()} que compõem o valor.`}
      onClose={onClose}
    >
      {entries.isError ? (
        <ErrorState
          message={errorMessage(entries.error)}
          onRetry={() => void entries.refetch()}
          isRetrying={entries.isFetching}
        />
      ) : entries.isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-14 w-full" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={ReceiptText}
          title="Nenhum lançamento neste mês"
          description="Os pagamentos, pendências e parcelas da categoria aparecem aqui."
        />
      ) : (
        <ul className="divide-y" aria-label="Lançamentos da categoria">
          {items.map((fact) => (
            <li key={fact.id}>
              <button
                type="button"
                onClick={() => openFact(fact)}
                className="flex w-full items-center gap-3 rounded-md px-1 py-3 text-left outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/70"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{factTitle(fact)}</span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {formatDate(fact.date)} · {FACT_SOURCE_LABELS[fact.source]}
                    {fact.sourceName && ` · ${fact.sourceName}`}
                    {fact.category.id !== category.id && ` · ${fact.category.name}`}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <MoneyValue cents={fact.amountCents} className="font-medium" />
                  {fact.status === 'forecast' && <StatusBadge status="pending" />}
                </span>
                <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </SideSheet>
  );
}
