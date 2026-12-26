import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/cn';

export interface DataColumn<T> {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  align?: 'left' | 'right';
  className?: string;
}

interface DataTableProps<T> {
  /** Descrição curta da tabela para leitores de tela. */
  caption: string;
  columns: DataColumn<T>[];
  rows: T[];
  getRowId: (row: T) => string;
  /** Versão em cartão para telas pequenas (sem rolagem horizontal). */
  renderMobileItem: (row: T) => ReactNode;
  onRowClick?: (row: T) => void;
  isLoading?: boolean;
  /** Conteúdo exibido quando não há linhas (normalmente um EmptyState). */
  empty?: ReactNode;
  footer?: ReactNode;
}

/**
 * Tabela quando há largura para ela (640 px no próprio espaço), lista de cartões quando não há. A mesma fonte de dados alimenta as duas
 * versões; só uma fica visível (a outra recebe display: none e sai da árvore de acessibilidade).
 */
export function DataTable<T>({
  caption,
  columns,
  rows,
  getRowId,
  renderMobileItem,
  onRowClick,
  isLoading,
  empty,
  footer,
}: DataTableProps<T>) {
  if (isLoading) {
    return (
      <div
        className="space-y-2"
        role="status"
        aria-busy="true"
        aria-label={`Carregando ${caption}`}
      >
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-14 w-full" />
        ))}
      </div>
    );
  }

  if (rows.length === 0 && empty) return <>{empty}</>;

  return (
    <div className="@container space-y-3">
      <div className="hidden overflow-hidden rounded-xl border bg-card @[40rem]:block">
        <Table>
          <caption className="sr-only">{caption}</caption>
          <TableHeader>
            <TableRow>
              {columns.map((column) => (
                <TableHead
                  key={column.id}
                  className={cn(column.align === 'right' && 'text-right', column.className)}
                >
                  {column.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow
                key={getRowId(row)}
                className={cn(
                  onRowClick &&
                    'cursor-pointer outline-none focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring/70 focus-visible:ring-inset',
                )}
                tabIndex={onRowClick ? 0 : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={
                  onRowClick
                    ? (event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          onRowClick(row);
                        }
                      }
                    : undefined
                }
              >
                {columns.map((column) => (
                  <TableCell
                    key={column.id}
                    className={cn(
                      'py-3',
                      column.align === 'right' && 'text-right',
                      column.className,
                    )}
                  >
                    {column.cell(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ul
        className="divide-y overflow-hidden rounded-xl border bg-card @[40rem]:hidden"
        aria-label={caption}
      >
        {rows.map((row) => (
          <li key={getRowId(row)}>
            {onRowClick ? (
              <button
                type="button"
                onClick={() => onRowClick(row)}
                className="block w-full px-4 py-3 text-left outline-none hover:bg-accent focus-visible:bg-accent"
              >
                {renderMobileItem(row)}
              </button>
            ) : (
              <div className="px-4 py-3">{renderMobileItem(row)}</div>
            )}
          </li>
        ))}
      </ul>

      {footer}
    </div>
  );
}

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}

/** Paginação simples e legível ("1–20 de 135"). */
export function Pagination({ page, pageSize, total, onPageChange }: PaginationProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);

  return (
    <nav aria-label="Paginação" className="flex items-center justify-between gap-3 text-sm">
      <span className="text-muted-foreground tabular-nums">
        {first}–{last} de {total}
      </span>
      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label="Página anterior"
        >
          <ChevronLeft />
          <span className="hidden sm:inline">Anterior</span>
        </Button>
        <span className="px-2 tabular-nums" aria-current="page">
          {page} / {pages}
        </span>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= pages}
          aria-label="Próxima página"
        >
          <span className="hidden sm:inline">Próxima</span>
          <ChevronRight />
        </Button>
      </div>
    </nav>
  );
}
