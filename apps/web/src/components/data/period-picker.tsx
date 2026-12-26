import { shiftYearMonth, type YearMonth } from '@opelaris/shared';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/cn';

import { formatYearMonth, shortMonthLabel } from '@/lib/format-period';

interface PeriodPickerProps {
  value: YearMonth;
  onChange: (value: YearMonth) => void;
  className?: string;
}

/** Seletor de mês: setas para navegar rápido + grade de meses para saltos maiores. */
export function PeriodPicker({ value, onChange, className }: PeriodPickerProps) {
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(value.year);
  const label = formatYearMonth(value);

  return (
    <div className={cn('inline-flex items-center justify-between gap-1', className)}>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Mês anterior"
        onClick={() => onChange(shiftYearMonth(value, -1))}
      >
        <ChevronLeft />
      </Button>

      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) setViewYear(value.year);
        }}
      >
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            className="min-w-44 font-semibold"
            aria-label={`Período: ${label}. Alterar mês`}
          >
            <CalendarDays aria-hidden className="text-muted-foreground" />
            {label}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-72" align="center">
          <div className="mb-3 flex items-center justify-between">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Ano anterior"
              onClick={() => setViewYear((y) => y - 1)}
            >
              <ChevronLeft />
            </Button>
            <span className="font-semibold tabular-nums" aria-live="polite">
              {viewYear}
            </span>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Próximo ano"
              onClick={() => setViewYear((y) => y + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {Array.from({ length: 12 }, (_, index) => index + 1).map((month) => {
              const selected = month === value.month && viewYear === value.year;
              return (
                <Button
                  key={month}
                  variant={selected ? 'default' : 'ghost'}
                  aria-pressed={selected}
                  aria-label={formatYearMonth({ year: viewYear, month })}
                  onClick={() => {
                    onChange({ year: viewYear, month });
                    setOpen(false);
                  }}
                >
                  {shortMonthLabel(month)}
                </Button>
              );
            })}
          </div>
        </PopoverContent>
      </Popover>

      <Button
        variant="ghost"
        size="icon"
        aria-label="Próximo mês"
        onClick={() => onChange(shiftYearMonth(value, 1))}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}
