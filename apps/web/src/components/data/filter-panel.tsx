import { ChevronDown, SlidersHorizontal } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

interface FilterPanelProps {
  /** Nome do grupo de filtros para leitores de tela. */
  label: string;
  /** Campo de pesquisa: fica sempre visível. */
  search: ReactNode;
  /** Há filtros aplicados além da pesquisa (avisado no botão enquanto o painel está fechado). */
  active: boolean;
  children: ReactNode;
}

/** Pesquisa e filtros de uma lista: grade no desktop; no celular, os filtros abrem por um botão. */
export function FilterPanel({ label, search, active, children }: FilterPanelProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <div role="group" aria-label={label} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      <div className="sm:col-span-2">{search}</div>
      <Button
        variant="outline"
        className="w-full justify-between sm:hidden"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen(!open)}
      >
        <span className="inline-flex items-center gap-2">
          <SlidersHorizontal aria-hidden />
          {active ? 'Filtros ativos' : 'Filtrar'}
        </span>
        <ChevronDown aria-hidden className={cn('transition-transform', open && 'rotate-180')} />
      </Button>
      <div id={panelId} className={cn('gap-2 sm:contents', open ? 'grid' : 'hidden')}>
        {children}
      </div>
    </div>
  );
}
