import { type Cents, formatBRL } from '@opelaris/shared';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartCard, ChartLegend } from './chart-card';
import { formatCompactBRL } from './chart-format';
import { ChartTooltipContent } from './chart-tooltip';

export interface BalancePoint {
  label: string;
  balanceCents: Cents;
  /** Realizado (até hoje) ou previsto (projeção da API — RN020). */
  kind: 'actual' | 'forecast';
}

interface ChartRow {
  label: string;
  actual: Cents | null;
  forecast: Cents | null;
}

const COLOR = 'var(--chart-balance)';

/**
 * Converte em duas séries que se encontram no último ponto realizado,
 * para a linha prevista (tracejada) continuar a realizada sem salto.
 */
function toRows(points: BalancePoint[]): ChartRow[] {
  const lastActual = points.findLastIndex((point) => point.kind === 'actual');
  return points.map((point, index) => ({
    label: point.label,
    actual: point.kind === 'actual' ? point.balanceCents : null,
    forecast: point.kind === 'forecast' || index === lastActual ? point.balanceCents : null,
  }));
}

/** Evolução do saldo com projeção (RF054, RF056), realizado e previsto visualmente distintos (RF059). */
export function BalanceChart({
  title,
  description,
  points,
  step = false,
}: {
  title: string;
  description?: string;
  points: BalancePoint[];
  /** Degraus: o saldo muda em datas específicas (previsão), sem sugerir variação gradual. */
  step?: boolean;
}) {
  const interpolation = step ? 'stepAfter' : 'monotone';
  const rows = toRows(points);
  const hasNegative = points.some((point) => point.balanceCents < 0);

  const table = (
    <table className="w-full text-sm">
      <caption className="sr-only">{title}</caption>
      <thead>
        <tr className="border-b text-left text-muted-foreground">
          <th className="py-2 font-medium">Data</th>
          <th className="py-2 text-right font-medium">Saldo</th>
          <th className="py-2 text-right font-medium">Tipo</th>
        </tr>
      </thead>
      <tbody>
        {points.map((point) => (
          <tr key={point.label} className="border-b last:border-0">
            <td className="py-2">{point.label}</td>
            <td className="py-2 text-right tabular-nums">{formatBRL(point.balanceCents)}</td>
            <td className="py-2 text-right">
              {point.kind === 'actual' ? 'Realizado' : 'Previsto'}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <ChartCard
      title={title}
      description={description}
      table={table}
      legend={
        <ChartLegend
          items={[
            { label: 'Realizado', color: COLOR, shape: 'line' as const, kind: 'actual' },
            { label: 'Previsto', color: COLOR, shape: 'dashed' as const, kind: 'forecast' },
          ].filter((item) => points.some((point) => point.kind === item.kind))}
        />
      }
    >
      <div className="h-64" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            accessibilityLayer={false}
            data={rows}
            margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
          >
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={{ stroke: 'var(--chart-axis)' }}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
              minTickGap={16}
            />
            <YAxis
              width={72}
              tickLine={false}
              axisLine={false}
              tickFormatter={formatCompactBRL}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
            />
            {hasNegative && <ReferenceLine y={0} stroke="var(--chart-axis)" />}
            <Tooltip
              cursor={{ stroke: 'var(--chart-axis)', strokeWidth: 1 }}
              content={({ active, payload, label }) => {
                const row = payload?.[0]?.payload as ChartRow | undefined;
                if (!active || !row) return null;
                const isForecast = row.actual === null;
                const value = row.actual ?? row.forecast ?? 0;
                return (
                  <ChartTooltipContent
                    title={String(label)}
                    rows={[
                      {
                        label: isForecast ? 'Previsto' : 'Realizado',
                        valueCents: value,
                        color: COLOR,
                        dashed: isForecast,
                      },
                    ]}
                  />
                );
              }}
            />
            <Line
              type={interpolation}
              dataKey="actual"
              stroke={COLOR}
              strokeWidth={2}
              dot={points.length === 1}
              activeDot={{ r: 4 }}
              connectNulls={false}
              isAnimationActive={false}
            />
            <Line
              type={interpolation}
              dataKey="forecast"
              stroke={COLOR}
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={points.length === 1}
              activeDot={{ r: 4 }}
              connectNulls={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
