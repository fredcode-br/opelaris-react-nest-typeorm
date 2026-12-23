import type { CategoryFact } from '@opelaris/shared';
import { ChevronRight, type LucideIcon } from 'lucide-react';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { StatusBadge } from '@/components/feedback/status-badge';
import { MoneyValue } from '@/components/money/money-value';
import { Skeleton } from '@/components/ui/skeleton';
import { useFinanceForms } from '@/features/finance/components/finance-forms-context';
import { formatDate } from '@/features/finance/lib/finance-format';
import { ApiError } from '@/lib/http';
import { FACT_SOURCE_LABELS } from '../lib/planning-format';

const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Verifique sua conexão e tente novamente.';

const factTitle = (fact: CategoryFact) =>
  fact.installmentNumber && fact.installmentsCount
    ? `${fact.description} (${fact.installmentNumber}/${fact.installmentsCount})`
    : fact.description;

interface FactListProps {
  query: {
    data?: CategoryFact[];
    isError: boolean;
    isLoading: boolean;
    isFetching: boolean;
    error: unknown;
    refetch: () => unknown;
  };
  label: string;
  empty: { icon: LucideIcon; title: string; description: string };
  /** Mostra o nome da categoria quando difere desta (folha de uma categoria). */
  categoryId?: string;
  /** Fecha o painel antes de abrir o detalhe do lançamento. */
  onOpen: () => void;
}

/** Lançamentos (fatos) que compõem um valor: pagamentos, pendências e parcelas (RF060). */
export function FactList({ query, label, empty, categoryId, onOpen }: FactListProps) {
  const forms = useFinanceForms();
  const openFact = (fact: CategoryFact) => {
    onOpen();
    if (fact.transactionId) forms.open({ kind: 'transaction-detail', id: fact.transactionId });
    else if (fact.purchaseId) forms.open({ kind: 'purchase-detail', id: fact.purchaseId });
    else if (fact.invoiceId) forms.open({ kind: 'invoice-detail', id: fact.invoiceId });
  };

  if (query.isError)
    return (
      <ErrorState
        message={errorMessage(query.error)}
        onRetry={() => void query.refetch()}
        isRetrying={query.isFetching}
      />
    );
  if (query.isLoading)
    return (
      <div className="space-y-2">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-14 w-full" />
        ))}
      </div>
    );
  const items = query.data ?? [];
  if (items.length === 0) return <EmptyState {...empty} />;
  return (
    <ul className="divide-y" aria-label={label}>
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
                {fact.category.id !== categoryId && ` · ${fact.category.name}`}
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
  );
}
