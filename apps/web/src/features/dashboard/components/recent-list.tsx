import type { RecentMovement } from '@opelaris/shared';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CreditCard,
  History,
  Scale,
} from 'lucide-react';
import { Link } from 'react-router';
import { EmptyState } from '@/components/feedback/empty-state';
import { MoneyValue } from '@/components/money/money-value';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useFinanceForms } from '@/features/finance/components/finance-forms-context';
import { categoryLabel } from '@/lib/category-label';
import { shortDate } from '../lib/dashboard-format';

const ICONS = {
  income: ArrowDownLeft,
  expense: ArrowUpRight,
  transfer: ArrowLeftRight,
  adjustment: Scale,
  invoice_payment: CreditCard,
};

/** Últimas 5 movimentações no saldo das contas (RF058). */
export function RecentList({ items }: { items: RecentMovement[] | undefined }) {
  const forms = useFinanceForms();
  const open = (item: RecentMovement) => {
    if (item.transactionId) forms.open({ kind: 'transaction-detail', id: item.transactionId });
    else if (item.transferId) forms.open({ kind: 'transfer-detail', id: item.transferId });
    else if (item.invoiceId) forms.open({ kind: 'invoice-detail', id: item.invoiceId });
  };

  return (
    <section aria-labelledby="recent-title" className="rounded-xl border bg-card p-5 shadow-xs">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h2 id="recent-title" className="font-semibold">
            Últimas movimentações
          </h2>
          <p className="text-sm text-muted-foreground">O que entrou e saiu das suas contas.</p>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link to="/movimentacoes">Ver todas</Link>
        </Button>
      </div>
      {!items ? (
        <div className="space-y-2" role="status" aria-label="Carregando movimentações">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-12 w-full" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={History}
          title="Nenhuma movimentação"
          description="Pagamentos, recebimentos e transferências aparecem aqui."
        />
      ) : (
        <ul className="divide-y" aria-label="Últimas movimentações">
          {items.map((item) => {
            const Icon = ICONS[item.kind];
            const clickable = Boolean(item.transactionId || item.transferId || item.invoiceId);
            const body = (
              <>
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent text-primary">
                  <Icon aria-hidden className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{item.description}</span>
                  <span className="block text-sm text-muted-foreground">
                    {shortDate(item.date)} · {item.account.name}
                    {item.category && ` · ${categoryLabel(item.category)}`}
                  </span>
                </span>
                <MoneyValue cents={item.amountCents} tone="auto" className="font-medium" />
              </>
            );
            return (
              <li key={item.id}>
                {clickable ? (
                  <button
                    type="button"
                    onClick={() => open(item)}
                    className="flex w-full items-center gap-3 rounded-md px-1 py-2.5 text-left outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/70"
                  >
                    {body}
                  </button>
                ) : (
                  <div className="flex items-center gap-3 px-1 py-2.5">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
