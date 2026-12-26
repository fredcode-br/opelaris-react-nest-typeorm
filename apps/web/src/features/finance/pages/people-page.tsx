import { formatBrazilianPhone, type PersonList } from '@opelaris/shared';
import { Plus, Users } from 'lucide-react';
import { useState } from 'react';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { PageHeader } from '@/components/layout/page-header';
import { MoneyValue } from '@/components/money/money-value';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { ApiError } from '@/lib/http';
import { usePeople } from '../api/finance-api';
import { useFinanceForms } from '../components/finance-forms-context';
import { PersonFormDialog } from '../components/person-form-dialog';
import { formatDate, todayIso } from '../lib/finance-format';

/** Pessoas que devem pagar movimentações do usuário (Q-31). */
export default function PeoplePage() {
  useDocumentTitle('Pessoas');
  const people = usePeople();
  const forms = useFinanceForms();
  const [creating, setCreating] = useState(false);
  const today = todayIso();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pessoas"
        description="Quem deve pagar a você movimentações da sua conta ou do seu cartão."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus aria-hidden />
            Nova pessoa
          </Button>
        }
      />
      {people.isError ? (
        <ErrorState
          message={people.error instanceof ApiError ? people.error.message : 'Tente novamente.'}
          onRetry={() => void people.refetch()}
        />
      ) : !people.data ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <>
          <p className="rounded-lg bg-muted px-3 py-2 text-sm">
            {reminderNotice(people.data.reminders)}
          </p>
          {people.data.items.length === 0 ? (
            <EmptyState
              icon={Users}
              title="Nenhuma pessoa cadastrada"
              description="Cadastre alguém e escolha em “Quem vai pagar” ao registrar uma movimentação ou compra no cartão."
            />
          ) : (
            <ul className="divide-y overflow-hidden rounded-xl border bg-card">
              {people.data.items.map((person) => (
                <li key={person.id}>
                  <button
                    type="button"
                    onClick={() => forms.open({ kind: 'person-detail', id: person.id })}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left outline-none hover:bg-accent/50 focus-visible:ring-[3px] focus-visible:ring-ring/70 focus-visible:ring-inset"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{person.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {formatBrazilianPhone(person.phone)}
                        {!person.remindersEnabled && ' · lembretes desligados'}
                      </span>
                    </span>
                    <span className="text-right">
                      <MoneyValue cents={person.openCents} className="font-medium" />
                      <span className="block text-xs text-muted-foreground">
                        {person.nextDueDate
                          ? `${person.nextDueDate < today ? 'venceu' : 'vence'} em ${formatDate(person.nextDueDate)}`
                          : 'nada em aberto'}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {creating && <PersonFormDialog onClose={() => setCreating(false)} />}
    </div>
  );
}

function reminderNotice({ active, daysBefore }: PersonList['reminders']): string {
  if (!active) {
    return 'O envio de lembretes pelo WhatsApp ainda não está ligado: nenhuma mensagem é enviada.';
  }
  const when =
    daysBefore === 0
      ? 'no dia do vencimento'
      : daysBefore === 1
        ? '1 dia antes do vencimento'
        : `${daysBefore} dias antes do vencimento`;
  return `Os lembretes saem pelo WhatsApp ${when}, entre 9h e 20h. No cartão, vale o vencimento da fatura de cada parcela.`;
}
