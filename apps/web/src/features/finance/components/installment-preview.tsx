import {
  type CategoryType,
  installmentDate,
  type InstallmentPlan,
  MAX_TRANSACTION_INSTALLMENTS,
  parseIsoDate,
  planInstallments,
} from '@opelaris/shared';
import { MoneyValue } from '@/components/money/money-value';
import { formatDate } from '../lib/finance-format';

/** O que será lançado num parcelamento (Q-35), antes de salvar. */
export function InstallmentPreview({
  type,
  plan,
  amountCents,
  dueDate,
}: {
  type: CategoryType;
  plan: InstallmentPlan;
  amountCents: number | null | undefined;
  dueDate: string;
}) {
  const { current, count } = plan;
  const valid =
    Number.isInteger(current) &&
    Number.isInteger(count) &&
    current >= 1 &&
    count >= Math.max(2, current) &&
    count <= MAX_TRANSACTION_INSTALLMENTS &&
    parseIsoDate(dueDate) !== null &&
    amountCents &&
    (plan.amountIs === 'installment' || amountCents >= count);
  if (!valid) return null;

  const items = planInstallments(amountCents, plan);
  const [first] = items;
  const last = items.at(-1);
  if (!first || !last) return null;
  const settled = type === 'income' ? 'recebidas' : 'pagas';
  return (
    <div
      className="grid gap-1 rounded-lg bg-muted px-3 py-2 text-sm sm:col-span-2"
      aria-live="polite"
    >
      <p>
        {items.length === 1 ? '1 parcela' : `${items.length} parcelas`} de{' '}
        <MoneyValue cents={last.amountCents} />
        {first.amountCents !== last.amountCents && (
          <>
            {' '}
            (as primeiras com <MoneyValue cents={first.amountCents} />)
          </>
        )}
        : {first.number}/{count} em <strong>{formatDate(dueDate)}</strong>
        {items.length > 1 && (
          <>
            {' '}
            até {last.number}/{count} em {formatDate(installmentDate(dueDate, last.offset))}
          </>
        )}
        .
      </p>
      {current > 1 && (
        <p className="text-muted-foreground">
          {current === 2
            ? `A parcela 1 não é lançada: já foi ${settled.slice(0, -1)} antes.`
            : `As parcelas 1 ${current === 3 ? 'e' : 'a'} ${current - 1} não são lançadas: já foram ${settled} antes.`}
        </p>
      )}
    </div>
  );
}
