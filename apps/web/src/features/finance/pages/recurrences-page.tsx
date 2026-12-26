import {
  type Recurrence,
  RECURRENCE_FREQUENCY_LABELS,
  type RecurrenceStatus,
} from '@opelaris/shared';
import { ArrowLeft, Plus, Repeat } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { CategoryIcon } from '@/components/data/category-icon';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { PageHeader } from '@/components/layout/page-header';
import { MoneyValue } from '@/components/money/money-value';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { ApiError } from '@/lib/http';
import { useRecurrences } from '../api/finance-api';
import { useFinanceForms } from '../components/finance-forms-context';
import { formatDate } from '../lib/finance-format';

const TABS: { status: RecurrenceStatus; label: string; empty: string }[] = [
  { status: 'active', label: 'Ativas', empty: 'Nenhuma compra recorrente ativa' },
  { status: 'paused', label: 'Pausadas', empty: 'Nenhuma compra recorrente pausada' },
  { status: 'ended', label: 'Encerradas', empty: 'Nenhuma compra recorrente encerrada' },
];

/** Compras recorrentes no cartão: ativas, pausadas e encerradas (RF103). */
export default function RecurrencesPage() {
  useDocumentTitle('Compras recorrentes');
  const recurrences = useRecurrences();
  const forms = useFinanceForms();
  const [tab, setTab] = useState<RecurrenceStatus>('active');
  const items = recurrences.data ?? [];
  const openForm = () => forms.open({ kind: 'recurrence-form', draft: {} });

  const renderItem = (item: Recurrence) => (
    <li key={item.id}>
      <button
        type="button"
        onClick={() => forms.open({ kind: 'recurrence-detail', id: item.id })}
        className="flex w-full items-center gap-3 px-4 py-3 text-left outline-none hover:bg-accent/50 focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:ring-inset"
      >
        <CategoryIcon icon={item.category.icon} color={item.category.color} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{item.description}</span>
          <span className="block text-xs text-muted-foreground">
            {RECURRENCE_FREQUENCY_LABELS[item.frequency]} · {item.card.name}
            {item.status === 'active' && item.nextDate && (
              <> · próxima em {formatDate(item.nextDate)}</>
            )}
          </span>
        </span>
        <MoneyValue cents={item.amountCents} className="font-medium" />
      </button>
    </li>
  );

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" asChild className="-ml-3">
        <Link to="/cartoes">
          <ArrowLeft aria-hidden />
          Cartões
        </Link>
      </Button>
      <PageHeader
        title="Compras recorrentes"
        description="Assinaturas e cobranças que se repetem no cartão. Cada uma entra na fatura sozinha, na data."
        actions={
          <Button onClick={openForm}>
            <Plus aria-hidden />
            Nova recorrente
          </Button>
        }
      />
      {recurrences.isError ? (
        <ErrorState
          message={
            recurrences.error instanceof ApiError ? recurrences.error.message : 'Tente novamente.'
          }
          onRetry={() => void recurrences.refetch()}
        />
      ) : recurrences.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <Tabs value={tab} onValueChange={(value) => setTab(value as RecurrenceStatus)}>
          <TabsList className="w-full sm:w-fit">
            {TABS.map(({ status, label }) => (
              <TabsTrigger key={status} value={status}>
                {label} ({items.filter((item) => item.status === status).length})
              </TabsTrigger>
            ))}
          </TabsList>
          {TABS.map(({ status, empty }) => {
            const visible = items.filter((item) => item.status === status);
            return (
              <TabsContent key={status} value={status} className="mt-4">
                {visible.length === 0 ? (
                  <EmptyState
                    icon={Repeat}
                    title={empty}
                    description="Cadastre assinaturas e outras cobranças fixas do cartão."
                  />
                ) : (
                  <ul className="divide-y overflow-hidden rounded-xl border bg-card">
                    {visible.map(renderItem)}
                  </ul>
                )}
              </TabsContent>
            );
          })}
        </Tabs>
      )}
    </div>
  );
}
