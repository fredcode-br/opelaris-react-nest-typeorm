import { type Cents, formatBRL } from '@opelaris/shared';
import { cn } from '@/lib/cn';

type MoneyTone = 'neutral' | 'income' | 'expense' | 'auto';

interface MoneyValueProps {
  cents: Cents;
  /**
   * - neutral: sem cor;
   * - income: verde com "+" (entrada);
   * - expense: cor de texto com "−" (saída) — vermelho fica reservado para atraso e excesso;
   * - auto: positivo = income, negativo = expense.
   */
  tone?: MoneyTone;
  className?: string;
}

/** Exibe um valor em reais. Cor nunca é o único indicador: entradas e saídas têm sinal. */
export function MoneyValue({ cents, tone = 'neutral', className }: MoneyValueProps) {
  const resolved: MoneyTone = tone === 'auto' ? (cents < 0 ? 'expense' : 'income') : tone;
  const absolute = formatBRL(Math.abs(cents));

  let text = formatBRL(cents);
  if (resolved === 'income') text = `+${absolute}`;
  if (resolved === 'expense') text = `-${absolute}`;

  return (
    <span
      data-money
      className={cn(
        'whitespace-nowrap tabular-nums',
        resolved === 'income' && 'text-income',
        resolved === 'expense' && 'text-expense',
        className,
      )}
    >
      {text}
    </span>
  );
}
