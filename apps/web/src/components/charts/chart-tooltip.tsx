import { formatBRL } from '@opelaris/shared';

export interface TooltipRow {
  label: string;
  valueCents: number;
  color: string;
  dashed?: boolean;
}

/** Tooltip padrão: valor em destaque, nome da série em segundo plano, chave em linha. */
export function ChartTooltipContent({ title, rows }: { title?: string; rows: TooltipRow[] }) {
  if (rows.length === 0) return null;
  return (
    <div className="min-w-40 rounded-lg border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-md">
      {title && <p className="mb-1.5 text-xs font-medium text-muted-foreground">{title}</p>}
      <ul className="space-y-1">
        {rows.map((row) => (
          <li key={row.label} className="flex items-center gap-2">
            <span
              aria-hidden
              className="w-3 border-t-2"
              style={{ borderColor: row.color, borderStyle: row.dashed ? 'dashed' : 'solid' }}
            />
            <span className="font-semibold tabular-nums">{formatBRL(row.valueCents)}</span>
            <span className="text-muted-foreground">{row.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
