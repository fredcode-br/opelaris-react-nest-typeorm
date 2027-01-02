import { type Cents, formatBRL, sumCents } from '@opelaris/shared';
import { ChevronDown } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { MoneyValue } from '@/components/money/money-value';
import { cn } from '@/lib/cn';
import { ChartCard } from './chart-card';
import { CATEGORICAL_SLOTS, chartSlotColor, formatPercent, percentOfTotal } from './chart-format';
import { ChartTooltipContent } from './chart-tooltip';

export interface CategorySlice {
  id: string;
  label: string;
  valueCents: Cents;
  /** Slot categórico fixo da categoria (1–8). A cor segue a categoria, não a posição. */
  colorSlot: number;
  /** Só em "Outras": as categorias reunidas nela, da maior para a menor. */
  grouped?: CategorySlice[];
}

interface CategoryDonutProps {
  title: string;
  description?: string;
  slices: CategorySlice[];
  onSelect?: (slice: CategorySlice) => void;
  actions?: ReactNode;
}

const OTHER_ID = '__other__';

/** Agrupa o excedente em "Outros" para nunca passar de 8 cores (+ cinza). */
function foldSlices(slices: CategorySlice[]): CategorySlice[] {
  const sorted = [...slices].sort((a, b) => b.valueCents - a.valueCents);
  if (sorted.length <= CATEGORICAL_SLOTS) return sorted;
  const kept = sorted.slice(0, CATEGORICAL_SLOTS - 1);
  const rest = sorted.slice(CATEGORICAL_SLOTS - 1);
  return [
    ...kept,
    {
      id: OTHER_ID,
      label: `Outras (${rest.length})`,
      valueCents: sumCents(rest.map((s) => s.valueCents)),
      colorSlot: 0,
      grouped: rest.map((slice) => ({ ...slice, colorSlot: 0 })),
    },
  ];
}

const ROW_CLASS = 'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm';
const ROW_BUTTON_CLASS = cn(
  ROW_CLASS,
  'outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/70',
);

/** Rosca + lista de gastos por categoria (RF053), com valores e percentuais visíveis. */
export function CategoryDonut({
  title,
  description,
  slices,
  onSelect,
  actions,
}: CategoryDonutProps) {
  const [otherOpen, setOtherOpen] = useState(false);
  const otherListId = useId();
  const data = foldSlices(slices);
  const total = sumCents(data.map((slice) => slice.valueCents));

  const table = (
    <table className="w-full text-sm">
      <caption className="sr-only">{title}</caption>
      <thead>
        <tr className="border-b text-left text-muted-foreground">
          <th className="py-2 font-medium">Categoria</th>
          <th className="py-2 text-right font-medium">Valor</th>
          <th className="py-2 text-right font-medium">Participação</th>
        </tr>
      </thead>
      <tbody>
        {data.map((slice) => (
          <tr key={slice.id} className="border-b last:border-0">
            <td className="py-2">{slice.label}</td>
            <td className="py-2 text-right tabular-nums">{formatBRL(slice.valueCents)}</td>
            <td className="py-2 text-right tabular-nums">
              {formatPercent(percentOfTotal(slice.valueCents, total))}
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="font-semibold">
          <td className="py-2">Total</td>
          <td className="py-2 text-right tabular-nums">{formatBRL(total)}</td>
          <td className="py-2 text-right">100%</td>
        </tr>
      </tfoot>
    </table>
  );

  const rowContent = (slice: CategorySlice) => (
    <>
      <span
        aria-hidden
        className="size-2.5 shrink-0 rounded-[3px]"
        style={{ background: chartSlotColor(slice.colorSlot) }}
      />
      <span className="flex min-w-0 flex-1 items-center gap-1">
        <span className="truncate">{slice.label}</span>
        {slice.grouped && (
          <ChevronDown
            aria-hidden
            className={cn(
              'size-4 shrink-0 text-muted-foreground transition-transform',
              otherOpen && 'rotate-180',
            )}
          />
        )}
      </span>
      <span className="text-muted-foreground tabular-nums">
        {formatPercent(percentOfTotal(slice.valueCents, total))}
      </span>
      <MoneyValue cents={slice.valueCents} className="min-w-22 text-right font-medium" />
    </>
  );

  const renderRow = (slice: CategorySlice) =>
    onSelect ? (
      <button type="button" onClick={() => onSelect(slice)} className={ROW_BUTTON_CLASS}>
        {rowContent(slice)}
      </button>
    ) : (
      <div className={ROW_CLASS}>{rowContent(slice)}</div>
    );

  return (
    <ChartCard title={title} description={description} table={table} actions={actions}>
      <div className="@container">
        <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-6 @md:grid-cols-[180px_minmax(0,1fr)]">
          <div className="relative mx-auto size-[180px]" aria-hidden>
            {/* Antes do gráfico no DOM: os detalhes da fatia precisam ficar por cima do total. */}
            <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
              <span className="text-xs text-muted-foreground">Total</span>
              <MoneyValue cents={total} className="text-lg font-semibold" />
            </div>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart accessibilityLayer={false}>
                <Pie
                  rootTabIndex={-1}
                  data={data}
                  dataKey="valueCents"
                  nameKey="label"
                  innerRadius="68%"
                  outerRadius="100%"
                  paddingAngle={0}
                  stroke="var(--card)"
                  strokeWidth={2}
                  isAnimationActive={false}
                >
                  {data.map((slice) => (
                    <Cell key={slice.id} fill={chartSlotColor(slice.colorSlot)} />
                  ))}
                </Pie>
                <Tooltip
                  content={({ active, payload }) => {
                    const slice = payload?.[0]?.payload as CategorySlice | undefined;
                    if (!active || !slice) return null;
                    return (
                      <ChartTooltipContent
                        title={formatPercent(percentOfTotal(slice.valueCents, total))}
                        rows={[
                          {
                            label: slice.label,
                            valueCents: slice.valueCents,
                            color: chartSlotColor(slice.colorSlot),
                          },
                        ]}
                      />
                    );
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <ul className="space-y-1" aria-label={`${title}: valores por categoria`}>
            {data.map((slice) => (
              <li key={slice.id}>
                {slice.grouped ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setOtherOpen((open) => !open)}
                      aria-expanded={otherOpen}
                      aria-controls={otherOpen ? otherListId : undefined}
                      className={ROW_BUTTON_CLASS}
                    >
                      {rowContent(slice)}
                    </button>
                    {otherOpen && (
                      <ul
                        id={otherListId}
                        aria-label={`${title}: categorias reunidas em Outras`}
                        className="mt-1 ml-3 space-y-1 border-l pl-1"
                      >
                        {slice.grouped.map((item) => (
                          <li key={item.id}>{renderRow(item)}</li>
                        ))}
                      </ul>
                    )}
                  </>
                ) : (
                  renderRow(slice)
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </ChartCard>
  );
}
