import { zodResolver } from '@hookform/resolvers/zod';
import {
  type Budget,
  type BudgetCreateData,
  type BudgetCreateInput,
  type BudgetKind,
  budgetCreateSchema,
  parseYearMonth,
} from '@opelaris/shared';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { FormField } from '@/components/form/form-field';
import { MoneyInput } from '@/components/money/money-input';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { FormAlert } from '@/features/auth/components/auth-card';
import { CategorySelect } from '@/features/finance/components/finance-selects';
import { applyApiErrors } from '@/lib/form-errors';
import { formatYearMonth } from '@/lib/format-period';
import { useCreateBudget, useUpdateBudget } from '../api/planning-api';

const FIELDS = ['categoryId', 'amountCents', 'description'] as const;

interface BudgetFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: BudgetKind;
  /** Mês da tela ("AAAA-MM"). */
  month: string;
  /** Limite/meta em edição: só o valor e a descrição mudam (RF108). */
  budget?: Budget;
}

const monthLabel = (month: string) => {
  const parsed = parseYearMonth(month);
  return parsed ? formatYearMonth(parsed).toLowerCase() : month;
};

/** Novo limite de despesa ou meta de receita (RF104, RF134) e alteração do valor (RF108). */
export function BudgetFormDialog({
  open,
  onOpenChange,
  kind,
  month,
  budget,
}: BudgetFormDialogProps) {
  const create = useCreateBudget();
  const update = useUpdateBudget();
  const [formError, setFormError] = useState<string | null>(null);
  const isLimit = kind === 'expense_limit';
  const form = useForm<BudgetCreateInput, unknown, BudgetCreateData>({
    resolver: zodResolver(budgetCreateSchema),
    values: {
      categoryId: budget?.category.id ?? '',
      month: budget?.month ?? month,
      amountCents: budget?.amountCents ?? (undefined as unknown as number),
      description: budget?.description ?? '',
    },
  });
  const { errors, isSubmitting } = form.formState;

  const close = (next: boolean) => {
    if (!next) {
      form.reset();
      setFormError(null);
    }
    onOpenChange(next);
  };

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      if (budget) {
        await update.mutateAsync({
          budgetId: budget.id,
          amountCents: values.amountCents,
          description: values.description,
          version: budget.version,
        });
        toast.success(isLimit ? 'Limite atualizado.' : 'Meta atualizada.');
      } else {
        await create.mutateAsync(values);
        toast.success(isLimit ? 'Limite definido.' : 'Meta definida.');
      }
      close(false);
    } catch (error) {
      setFormError(applyApiErrors(error, form.setError, FIELDS));
    }
  });

  const title = budget
    ? isLimit
      ? `Editar limite de ${budget.category.name}`
      : `Editar meta de ${budget.category.name}`
    : isLimit
      ? 'Novo limite de despesa'
      : 'Nova meta de receita';

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Vale para {monthLabel(budget?.month ?? month)}.{' '}
            {isLimit
              ? 'Ao chegar a 80% e a 100% você recebe um aviso; nenhuma despesa é bloqueada.'
              : 'Acompanhe quanto já recebeu, quanto está previsto e quanto falta.'}
          </DialogDescription>
        </DialogHeader>
        <form id="budget-form" onSubmit={onSubmit} noValidate className="grid gap-4">
          <FormAlert message={formError} />
          {!budget && (
            <FormField
              label="Categoria"
              error={errors.categoryId?.message}
              required
              description="O valor da categoria principal inclui as subcategorias dela."
            >
              {(control) => (
                <Controller
                  control={form.control}
                  name="categoryId"
                  render={({ field }) => (
                    <CategorySelect
                      {...control}
                      type={isLimit ? 'expense' : 'income'}
                      value={field.value || null}
                      onChange={field.onChange}
                    />
                  )}
                />
              )}
            </FormField>
          )}
          <FormField
            label={isLimit ? 'Limite do mês' : 'Meta do mês'}
            error={errors.amountCents?.message}
            required
          >
            {(control) => (
              <Controller
                control={form.control}
                name="amountCents"
                render={({ field }) => (
                  <MoneyInput
                    {...control}
                    value={field.value ?? null}
                    onValueChange={(cents) => field.onChange(cents ?? undefined)}
                  />
                )}
              />
            )}
          </FormField>
          <FormField label="Descrição" error={errors.description?.message}>
            {(control) => (
              <Input
                {...control}
                maxLength={255}
                placeholder={isLimit ? 'Ex.: Mercado e restaurantes' : 'Ex.: Salário e extras'}
                {...form.register('description')}
              />
            )}
          </FormField>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="budget-form" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
