import { type Cents, formatBRL } from '@opelaris/shared';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartCard, ChartLegend } from './chart-card';
import { formatCompactBRL } from './chart-format';
import { ChartTooltipContent } from './chart-tooltip';

export interface IncomeExpensePoint {
  /** Rótulo do período ("Dez", "Sem 2"...). */
  label: string;
  incomeCents: Cents;
  expenseCents: Cents;
}

const INCOME = { label: 'Receitas', color: 'var(--chart-income)' };
const EXPENSE = { label: 'Despesas', color: 'var(--chart-expense)' };

/** Comparação de receitas e despesas por período (RF054), barras lado a lado, um único eixo. */
export function IncomeExpenseChart({
  title,
  description,
  data,
}: {
  title: string;
  description?: string;
  data: IncomeExpensePoint[];
}) {
  const table = (
    <table className="w-full text-sm">
      <caption className="sr-only">{title}</caption>
      <thead>
        <tr className="border-b text-left text-muted-foreground">
          <th className="py-2 font-medium">Período</th>
          <th className="py-2 text-right font-medium">Receitas</th>
          <th className="py-2 text-right font-medium">Despesas</th>
          <th className="py-2 text-right font-medium">Resultado</th>
        </tr>
      </thead>
      <tbody>
        {data.map((point) => (
          <tr key={point.label} className="border-b last:border-0">
            <td className="py-2">{point.label}</td>
            <td className="py-2 text-right tabular-nums">{formatBRL(point.incomeCents)}</td>
            <td className="py-2 text-right tabular-nums">{formatBRL(point.expenseCents)}</td>
            <td className="py-2 text-right tabular-nums">
              {formatBRL(point.incomeCents - point.expenseCents)}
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
      legend={<ChartLegend items={[INCOME, EXPENSE]} />}
    >
      <div className="h-64" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            accessibilityLayer={false}
            data={data}
            barGap={2}
            barCategoryGap="28%"
            margin={{ top: 4, right: 4, left: 0, bottom: 0 }}
          >
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={{ stroke: 'var(--chart-axis)' }}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
            />
            <YAxis
              width={72}
              tickLine={false}
              axisLine={false}
              tickFormatter={formatCompactBRL}
              tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
            />
            <Tooltip
              cursor={{ fill: 'var(--muted)', opacity: 0.6 }}
              content={({ active, payload, label }) => {
                const point = payload?.[0]?.payload as IncomeExpensePoint | undefined;
                if (!active || !point) return null;
                return (
                  <ChartTooltipContent
                    title={String(label)}
                    rows={[
                      { ...INCOME, valueCents: point.incomeCents },
                      { ...EXPENSE, valueCents: point.expenseCents },
                    ]}
                  />
                );
              }}
            />
            <Bar
              dataKey="incomeCents"
              name={INCOME.label}
              fill={INCOME.color}
              radius={[4, 4, 0, 0]}
              maxBarSize={28}
              isAnimationActive={false}
            />
            <Bar
              dataKey="expenseCents"
              name={EXPENSE.label}
              fill={EXPENSE.color}
              radius={[4, 4, 0, 0]}
              maxBarSize={28}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
