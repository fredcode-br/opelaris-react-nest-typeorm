import { zodResolver } from '@hookform/resolvers/zod';
import {
  type SettlementCreateInput,
  settlementCreateSchema,
  type TransactionDetail,
} from '@opelaris/shared';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { FormField } from '@/components/form/form-field';
import { MoneyInput } from '@/components/money/money-input';
import { MoneyValue } from '@/components/money/money-value';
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
import { applyApiErrors } from '@/lib/form-errors';
import { useSettleTransaction } from '../api/finance-api';
import { todayIso } from '../lib/finance-format';

/** Pagamento/recebimento total ou parcial (RF032). */
export function SettlementDialog({
  transaction,
  onClose,
}: {
  transaction: TransactionDetail;
  onClose: () => void;
}) {
  const settle = useSettleTransaction();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<SettlementCreateInput>({
    resolver: zodResolver(settlementCreateSchema),
    defaultValues: { amountCents: transaction.remainingCents, settledOn: todayIso() },
  });
  const { errors, isSubmitting } = form.formState;
  const isIncome = transaction.type === 'income';

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await settle.mutateAsync({ ...values, transactionId: transaction.id });
      toast.success(
        result.status === 'pending'
          ? 'Pagamento parcial registrado.'
          : isIncome
            ? 'Recebimento registrado.'
            : 'Pagamento registrado.',
      );
      onClose();
    } catch (error) {
      setFormError(applyApiErrors(error, form.setError, ['amountCents', 'settledOn']));
    }
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isIncome ? 'Registrar recebimento' : 'Registrar pagamento'}</DialogTitle>
          <DialogDescription>
            Falta <MoneyValue cents={transaction.remainingCents} /> de {transaction.description}.
            Informe um valor menor para registrar um pagamento parcial.
          </DialogDescription>
        </DialogHeader>
        <form id="settlement-form" onSubmit={onSubmit} noValidate className="grid gap-4">
          <FormAlert message={formError} />
          <FormField label="Valor" error={errors.amountCents?.message} required>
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
          <FormField label="Data" error={errors.settledOn?.message} required>
            {(control) => (
              <Input {...control} type="date" max={todayIso()} {...form.register('settledOn')} />
            )}
          </FormField>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="settlement-form" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : 'Confirmar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
