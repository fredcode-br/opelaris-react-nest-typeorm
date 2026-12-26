import { FORECAST_HORIZONS, type ForecastHorizon, formatBRL } from '@opelaris/shared';
import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { BalanceChart } from '@/components/charts/balance-chart';
import { ErrorState } from '@/components/feedback/error-state';
import { MoneyValue } from '@/components/money/money-value';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { formatDate } from '@/features/finance/lib/finance-format';
import { useForecast } from '../api/dashboard-api';
import { samplePoints, shortDate } from '../lib/dashboard-format';

/**
 * Previsão de saldo (RF056, RN020): saldo de hoje + o que está para entrar − o que está para
 * sair, com faturas pelo valor a pagar (sem somar as parcelas de novo).
 */
export function ForecastPanel({ accountId }: { accountId?: string }) {
  const [horizon, setHorizon] = useState<ForecastHorizon>(30);
  const forecast = useForecast({ horizon, ...(accountId ? { accountId } : {}) });
  const data = forecast.data;

  const horizonPicker = (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      value={String(horizon)}
      onValueChange={(value) => value && setHorizon(Number(value) as ForecastHorizon)}
      aria-label="Horizonte da previsão"
    >
      {FORECAST_HORIZONS.map((days) => (
        <ToggleGroupItem key={days} value={String(days)} aria-label={`${days} dias`}>
          {days}d
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );

  const recurringOut = data ? data.recurringCents + data.recurringExpenseCents : 0;
  const recurring = [
    ...(data && data.recurringIncomeCents > 0 ? [`+${formatBRL(data.recurringIncomeCents)}`] : []),
    ...(recurringOut > 0 ? [`−${formatBRL(recurringOut)}`] : []),
  ];

  if (forecast.isError)
    return (
      <ErrorState
        message="Não foi possível calcular a previsão."
        onRetry={() => void forecast.refetch()}
        isRetrying={forecast.isFetching}
      />
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Previsão de saldo</h2>
          <p className="text-sm text-muted-foreground">
            Pelos lançamentos pendentes, faturas e transferências agendadas.
          </p>
        </div>
        {horizonPicker}
      </div>
      {!data ? (
        <Skeleton className="h-80 w-full rounded-xl" />
      ) : (
        <>
          <dl className="grid gap-3 rounded-xl border bg-card p-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-muted-foreground">Saldo hoje</dt>
              <dd>
                <MoneyValue cents={data.startBalanceCents} className="text-lg font-semibold" />
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Previsto em {formatDate(data.to)}</dt>
              <dd>
                <MoneyValue
                  cents={data.endBalanceCents}
                  tone={data.endBalanceCents < 0 ? 'expense' : 'neutral'}
                  className="text-lg font-semibold"
                />
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Menor saldo previsto</dt>
              <dd>
                <MoneyValue
                  cents={data.lowest.balanceCents}
                  tone={data.lowest.balanceCents < 0 ? 'expense' : 'neutral'}
                  className="text-lg font-semibold"
                />{' '}
                <span className="text-muted-foreground">em {formatDate(data.lowest.date)}</span>
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Entradas e saídas</dt>
              <dd className="tabular-nums">
                +{formatBRL(data.incomeCents)} · −
                {formatBRL(data.expenseCents + data.invoicesCents)}
                {recurring.length > 0 && (
                  <span className="block text-muted-foreground">
                    Inclui recorrentes futuras: {recurring.join(' · ')}
                  </span>
                )}
                {data.transfersCents !== 0 && (
                  <span className="block text-muted-foreground">
                    Transferências: {formatBRL(data.transfersCents)}
                  </span>
                )}
              </dd>
            </div>
          </dl>
          {data.overdue.count > 0 && (
            <p
              role="note"
              className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm"
            >
              <TriangleAlert
                aria-hidden
                className="mt-0.5 size-4 shrink-0 text-warning-foreground"
              />
              <span>
                {data.overdue.count === 1
                  ? '1 lançamento em atraso entrou na previsão como se fosse hoje'
                  : `${data.overdue.count} lançamentos em atraso entraram na previsão como se fossem hoje`}
                {data.overdue.expenseCents > 0 &&
                  ` (a pagar: ${formatBRL(data.overdue.expenseCents)}`}
                {data.overdue.incomeCents > 0 &&
                  `${data.overdue.expenseCents > 0 ? '; ' : ' ('}a receber: ${formatBRL(data.overdue.incomeCents)}`}
                {(data.overdue.expenseCents > 0 || data.overdue.incomeCents > 0) && ')'}.
              </span>
            </p>
          )}
          <BalanceChart
            title={`Saldo nos próximos ${data.horizon} dias`}
            description="O saldo muda nas datas de vencimento e recebimento."
            step
            points={samplePoints(data.points).map((point, index) => ({
              label: shortDate(point.date),
              balanceCents: point.balanceCents,
              kind: index === 0 ? 'actual' : 'forecast',
            }))}
          />
        </>
      )}
    </div>
  );
}
