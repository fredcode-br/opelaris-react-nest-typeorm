import {
  formatBrazilianPhone,
  type PersonDetail,
  type PersonOpenItem,
  type ReminderStatus,
} from '@opelaris/shared';
import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ErrorState } from '@/components/feedback/error-state';
import { MoneyValue } from '@/components/money/money-value';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/http';
import { useDeletePerson, usePerson } from '../api/finance-api';
import { formatDate, formatDateTime, todayIso } from '../lib/finance-format';
import { ConfirmDialog } from './confirm-dialog';
import type { FinanceSheet } from './finance-forms-context';
import { PersonFormDialog } from './person-form-dialog';
import { SideSheet } from './side-sheet';

const REMINDER_LABELS: Record<ReminderStatus, string> = {
  sent: 'Enviado',
  failed: 'Recusado pelo WhatsApp',
  unconfirmed: 'Sem confirmação do WhatsApp',
};
const FIRST_ITEMS = 10;

const errorMessage = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Não foi possível concluir. Tente novamente.';

/** Pessoa: o que está em aberto, por vencimento, e os lembretes enviados (Q-31). */
export function PersonDetailSheet({
  id,
  onClose,
  onOpen,
}: {
  id: string;
  onClose: () => void;
  onOpen: (sheet: FinanceSheet) => void;
}) {
  const query = usePerson(id);
  const remove = useDeletePerson();
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null);
  const person = query.data;

  return (
    <SideSheet
      title={person?.name ?? 'Pessoa'}
      description={person && formatBrazilianPhone(person.phone)}
      onClose={onClose}
    >
      {query.isError ? (
        <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : !person ? (
        <div className="space-y-3" role="status" aria-label="Carregando pessoa">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : (
        <div className="space-y-6">
          <div>
            <p className="text-sm text-muted-foreground">Em aberto</p>
            <p className="text-2xl font-semibold">
              <MoneyValue cents={person.openCents} />
            </p>
            {!person.remindersEnabled && (
              <p className="text-sm text-muted-foreground">
                Lembretes desligados para esta pessoa.
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setDialog('edit')}>
              <Pencil aria-hidden />
              Editar
            </Button>
            <Button
              variant="ghost"
              className="text-destructive"
              onClick={() => setDialog('delete')}
            >
              <Trash2 aria-hidden />
              Excluir
            </Button>
          </div>
          <OpenItems items={person.openItems} onOpen={onOpen} />
          <Reminders reminders={person.reminders} />
        </div>
      )}
      {person && dialog === 'edit' && (
        <PersonFormDialog person={person} onClose={() => setDialog(null)} />
      )}
      <ConfirmDialog
        open={dialog === 'delete'}
        onOpenChange={(open) => !open && setDialog(null)}
        title="Excluir pessoa?"
        description="O nome, o telefone e os lembretes dela são apagados. As movimentações continuam, sem ninguém atribuído, mas as receitas a receber geradas por compras no cartão e ainda não recebidas são removidas."
        confirmLabel="Excluir"
        destructive
        pending={remove.isPending}
        onConfirm={() =>
          remove.mutate(id, {
            onSuccess: () => {
              toast.success('Pessoa excluída.');
              onClose();
            },
            onError: (error) => toast.error(errorMessage(error)),
          })
        }
      />
    </SideSheet>
  );
}

function OpenItems({
  items,
  onOpen,
}: {
  items: PersonOpenItem[];
  onOpen: (sheet: FinanceSheet) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? items : items.slice(0, FIRST_ITEMS);
  const today = todayIso();
  return (
    <section aria-labelledby="open-items-title" className="space-y-2">
      <h3 id="open-items-title" className="text-sm font-semibold">
        Vencimentos
      </h3>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nada em aberto. Escolha esta pessoa em “Responsável” ao registrar uma movimentação ou
          compra no cartão.
        </p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {visible.map((item) => (
            <li key={item.key} className="flex items-center gap-3 px-4 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{item.description}</p>
                <p className="text-xs text-muted-foreground">
                  {item.dueDate < today ? 'Venceu' : 'Vence'} em {formatDate(item.dueDate)}
                  {item.cardName && ' · fechamento da fatura'}
                </p>
                {item.cardItems.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {item.cardItems.map((entry) => entry.description).join(', ')}
                  </p>
                )}
              </div>
              <MoneyValue cents={item.amountCents} />
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Ver ${item.description}, vencimento ${formatDate(item.dueDate)}`}
                onClick={() => onOpen({ kind: 'transaction-detail', id: item.transactionId })}
              >
                Ver
              </Button>
            </li>
          ))}
        </ul>
      )}
      {visible.length < items.length && (
        <Button variant="ghost" size="sm" onClick={() => setShowAll(true)}>
          Ver todos ({items.length})
        </Button>
      )}
    </section>
  );
}

function Reminders({ reminders }: { reminders: PersonDetail['reminders'] }) {
  if (reminders.length === 0) return null;
  return (
    <section aria-labelledby="reminders-title" className="space-y-2">
      <h3 id="reminders-title" className="text-sm font-semibold">
        Lembretes
      </h3>
      <ul className="divide-y rounded-xl border">
        {reminders.map((item) => (
          <li key={item.id} className="flex items-center gap-3 px-4 py-2 text-sm">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{REMINDER_LABELS[item.status]}</p>
              <p className="text-xs text-muted-foreground">
                {formatDateTime(item.createdAt)} · vencimento {formatDate(item.dueDate)}
              </p>
            </div>
            <MoneyValue cents={item.amountCents} />
          </li>
        ))}
      </ul>
    </section>
  );
}
