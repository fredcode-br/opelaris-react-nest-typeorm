import type { Card } from '@opelaris/shared';
import { MoneyValue } from '@/components/money/money-value';
import { cn } from '@/lib/cn';

/** Limite usado × disponível (RF066, RF087). O texto carrega a informação; a barra só reforça. */
export function LimitBar({
  card,
}: {
  card: Pick<Card, 'limitCents' | 'usedCents' | 'availableCents'>;
}) {
  const over = card.availableCents < 0;
  const percent =
    card.limitCents > 0 ? Math.min(100, Math.round((card.usedCents * 100) / card.limitCents)) : 0;
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <span>
          <span className="text-muted-foreground">Usado </span>
          <MoneyValue cents={card.usedCents} className="font-medium" />
          <span className="text-muted-foreground">
            {' '}
            de <MoneyValue cents={card.limitCents} />
          </span>
        </span>
        {over ? (
          <span className="font-medium text-destructive">
            Acima do limite em <MoneyValue cents={-card.availableCents} />
          </span>
        ) : (
          <span>
            <span className="text-muted-foreground">Disponível </span>
            <MoneyValue cents={card.availableCents} className="font-medium" />
          </span>
        )}
      </div>
      <div
        role="progressbar"
        aria-label="Limite usado"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent}% do limite usado`}
        className="h-2 overflow-hidden rounded-full bg-muted"
      >
        <div
          className={cn('h-full rounded-full', over ? 'bg-destructive' : 'bg-primary')}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
