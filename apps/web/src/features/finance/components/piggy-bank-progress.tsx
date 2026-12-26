import type { PiggyBank } from '@opelaris/shared';
import { MoneyValue } from '@/components/money/money-value';

/** Quanto do objetivo já foi guardado. Só aparece em cofrinho com objetivo. */
export function PiggyBankProgress({ piggyBank }: { piggyBank: PiggyBank }) {
  const { targetCents, percent, missingCents, name } = piggyBank;
  if (targetCents === null || percent === null || missingCents === null) return null;
  const width = Math.min(100, percent);
  return (
    <div className="space-y-1.5">
      <div
        role="progressbar"
        aria-label={`Objetivo de ${name}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={width}
        aria-valuetext={`${percent}% do objetivo`}
        className="h-2 overflow-hidden rounded-full bg-muted"
      >
        <div className="h-full rounded-full bg-brand" style={{ width: `${width}%` }} />
      </div>
      <p className="flex flex-wrap justify-between gap-x-3 text-xs text-muted-foreground">
        <span>
          {percent}% de <MoneyValue cents={targetCents} />
        </span>
        {missingCents > 0 ? (
          <span>
            Faltam <MoneyValue cents={missingCents} />
          </span>
        ) : (
          <span className="font-medium text-success-foreground">Objetivo atingido</span>
        )}
      </p>
    </div>
  );
}
