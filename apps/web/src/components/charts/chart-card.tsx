import { ChartColumn, Table2 } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

interface ChartCardProps {
  title: string;
  description?: ReactNode;
  /** O gráfico. */
  children: ReactNode;
  /** Mesmos dados em tabela: alternativa acessível e para leitura exata dos valores. */
  table: ReactNode;
  legend?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

/** Moldura padrão de gráfico: título, legenda e alternância gráfico ↔ tabela. */
export function ChartCard({
  title,
  description,
  children,
  table,
  legend,
  actions,
  className,
}: ChartCardProps) {
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      className={cn('rounded-xl border bg-card p-5 shadow-xs', className)}
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 id={titleId} className="font-semibold">
            {title}
          </h2>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {actions}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setView(view === 'chart' ? 'table' : 'chart')}
            aria-pressed={view === 'table'}
          >
            {view === 'chart' ? <Table2 aria-hidden /> : <ChartColumn aria-hidden />}
            {view === 'chart' ? 'Ver tabela' : 'Ver gráfico'}
          </Button>
        </div>
      </div>
      {view === 'chart' ? (
        <>
          {legend && <div className="mb-3">{legend}</div>}
          {children}
        </>
      ) : (
        <div className="overflow-x-auto">{table}</div>
      )}
    </section>
  );
}

interface LegendItem {
  label: string;
  color: string;
  shape?: 'box' | 'line' | 'dashed';
}

/** Legenda com a forma da marca (caixa para barras/fatias, linha para linhas). */
export function ChartLegend({ items }: { items: LegendItem[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
      {items.map(({ label, color, shape = 'box' }) => (
        <li key={label} className="flex items-center gap-2">
          {shape === 'box' ? (
            <span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: color }} />
          ) : (
            <span
              aria-hidden
              className="w-4 border-t-2"
              style={{ borderColor: color, borderStyle: shape === 'dashed' ? 'dashed' : 'solid' }}
            />
          )}
          {label}
        </li>
      ))}
    </ul>
  );
}
