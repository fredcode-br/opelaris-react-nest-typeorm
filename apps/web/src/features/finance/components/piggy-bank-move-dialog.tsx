import { zodResolver } from '@hookform/resolvers/zod';
import {
  type Account,
  type PiggyBank,
  type PiggyBankMoveData,
  piggyBankMoveSchema,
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
import { FormAlert } from '@/features/auth/components/auth-card';
import { applyApiErrors } from '@/lib/form-errors';
import { type PiggyBankMove, useMovePiggyBank } from '../api/finance-api';

/** Guardar ou resgatar. O limite de cada operação é conferido pela API. */
export function PiggyBankMoveDialog({
  account,
  piggyBank,
  move,
  onClose,
}: {
  account: Pick<Account, 'name' | 'availableCents'>;
  piggyBank: PiggyBank;
  move: PiggyBankMove;
  onClose: () => void;
}) {
  const mutation = useMovePiggyBank();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<PiggyBankMoveData>({
    resolver: zodResolver(piggyBankMoveSchema),
    defaultValues: { amountCents: 0 },
  });
  const { errors, isSubmitting } = form.formState;
  const isDeposit = move === 'deposit';
  const maxCents = isDeposit ? account.availableCents : piggyBank.savedCents;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await mutation.mutateAsync({ ...values, piggyBankId: piggyBank.id, move });
      toast.success(isDeposit ? 'Dinheiro guardado.' : 'Dinheiro resgatado.');
      onClose();
    } catch (error) {
      setFormError(applyApiErrors(error, form.setError, ['amountCents']));
    }
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {isDeposit ? 'Guardar em' : 'Resgatar de'} {piggyBank.name}
          </DialogTitle>
          <DialogDescription>
            {isDeposit ? `Disponível na conta ${account.name}: ` : 'Guardado no cofrinho: '}
            <MoneyValue cents={maxCents} />
          </DialogDescription>
        </DialogHeader>
        <form id="piggy-bank-move-form" onSubmit={onSubmit} noValidate className="grid gap-4">
          <FormAlert message={formError} />
          <FormField label="Valor" error={errors.amountCents?.message} required>
            {(control) => (
              <Controller
                control={form.control}
                name="amountCents"
                render={({ field }) => (
                  <MoneyInput
                    {...control}
                    value={field.value}
                    onValueChange={(cents) => field.onChange(cents ?? 0)}
                  />
                )}
              />
            )}
          </FormField>
          {!isDeposit && piggyBank.savedCents > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="justify-self-start"
              onClick={() =>
                form.setValue('amountCents', piggyBank.savedCents, { shouldValidate: true })
              }
            >
              Resgatar tudo
            </Button>
          )}
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="piggy-bank-move-form" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : isDeposit ? 'Guardar' : 'Resgatar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
