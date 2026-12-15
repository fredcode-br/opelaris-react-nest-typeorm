import { type Budget, MAX_BUDGET_REPEAT, parseYearMonth, shiftYearMonth } from '@opelaris/shared';
import { useId, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ApiError } from '@/lib/http';
import { formatYearMonth } from '@/lib/format-period';
import { useRepeatBudget } from '../api/planning-api';

const OPTIONS = Array.from({ length: MAX_BUDGET_REPEAT }, (_, index) => index + 1);

/** RF109 / Q-21: repete o valor nos próximos meses sem alterar os que já têm valor. */
export function BudgetRepeatDialog({
  budget,
  onOpenChange,
}: {
  budget: Budget | null;
  onOpenChange: (open: boolean) => void;
}) {
  const repeat = useRepeatBudget();
  const [months, setMonths] = useState(3);
  const id = useId();
  const start = budget ? parseYearMonth(budget.month) : null;
  const until = start ? formatYearMonth(shiftYearMonth(start, months)).toLowerCase() : '';

  const submit = () => {
    if (!budget) return;
    repeat.mutate(
      { budgetId: budget.id, months },
      {
        onSuccess: ({ created, skipped }) => {
          const parts = [
            created === 1 ? 'Repetido em 1 mês.' : `Repetido em ${created} meses.`,
            skipped > 0 &&
              (skipped === 1
                ? '1 mês já tinha valor e não foi alterado.'
                : `${skipped} meses já tinham valor e não foram alterados.`),
          ];
          toast.success(parts.filter(Boolean).join(' '));
          onOpenChange(false);
        },
        onError: (error) =>
          toast.error(error instanceof ApiError ? error.message : 'Não foi possível repetir.'),
      },
    );
  };

  return (
    <Dialog open={Boolean(budget)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Repetir nos próximos meses</DialogTitle>
          <DialogDescription>
            {budget?.kind === 'income_goal' ? 'A meta' : 'O limite'} de {budget?.category.name} será
            copiado para os meses seguintes. Meses que já têm valor para esta categoria não mudam.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <Label htmlFor={id}>Quantidade de meses</Label>
          <Select value={String(months)} onValueChange={(value) => setMonths(Number(value))}>
            <SelectTrigger id={id} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {OPTIONS.map((option) => (
                <SelectItem key={option} value={String(option)}>
                  {option === 1 ? '1 mês' : `${option} meses`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-sm text-muted-foreground">Até {until}.</p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={repeat.isPending}>
            {repeat.isPending ? 'Repetindo…' : 'Repetir'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
