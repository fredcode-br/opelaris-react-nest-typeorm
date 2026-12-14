import { zodResolver } from '@hookform/resolvers/zod';
import { type Account, formatBRL } from '@opelaris/shared';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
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
import { Switch } from '@/components/ui/switch';
import { FormAlert } from '@/features/auth/components/auth-card';
import { applyApiErrors } from '@/lib/form-errors';
import { useAdjustAccount } from '../api/finance-api';
import { todayIso } from '../lib/finance-format';

const formSchema = z.object({
  balanceCents: z.number({ message: 'Informe o saldo correto.' }).int().min(0),
  date: z.string().min(1, 'Informe a data.'),
  reason: z
    .string()
    .trim()
    .min(1, 'Informe o motivo do ajuste.')
    .max(200, 'Use até 200 caracteres.'),
});
type FormValues = z.infer<typeof formSchema>;

/**
 * Ajuste de saldo (RF015, US002): o usuário informa o saldo correto e a diferença vira
 * um lançamento de ajuste com motivo, preservando o saldo inicial e o histórico.
 */
export function AdjustmentDialog({
  account,
  open,
  onOpenChange,
}: {
  account: Account;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const adjust = useAdjustAccount();
  const [negative, setNegative] = useState(account.balanceCents < 0);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { balanceCents: Math.abs(account.balanceCents), date: todayIso(), reason: '' },
  });
  const { errors, isSubmitting } = form.formState;
  const balance = useWatch({ control: form.control, name: 'balanceCents' });
  const target = negative ? -balance : balance;
  const difference = target - account.balanceCents;

  const close = (next: boolean) => {
    if (!next) {
      form.reset({ balanceCents: Math.abs(account.balanceCents), date: todayIso(), reason: '' });
      setNegative(account.balanceCents < 0);
      setFormError(null);
    }
    onOpenChange(next);
  };

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    if (difference === 0) {
      setFormError('O saldo informado é igual ao atual: não há o que ajustar.');
      return;
    }
    try {
      await adjust.mutateAsync({
        accountId: account.id,
        amountCents: difference,
        date: values.date,
        reason: values.reason.trim(),
      });
      toast.success('Saldo ajustado.');
      close(false);
    } catch (error) {
      setFormError(applyApiErrors(error, form.setError, ['date', 'reason']));
    }
  });

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ajustar saldo de {account.name}</DialogTitle>
          <DialogDescription>
            Saldo atual no Opelaris: {formatBRL(account.balanceCents)}. A diferença fica registrada
            no extrato como ajuste.
          </DialogDescription>
        </DialogHeader>
        <form id="adjust-form" onSubmit={onSubmit} noValidate className="grid gap-4">
          <FormAlert message={formError} />
          <FormField
            label="Saldo correto"
            error={errors.balanceCents?.message}
            required
            description={
              <span className="flex items-center gap-2">
                <Switch
                  id="adjust-negative"
                  checked={negative}
                  onCheckedChange={setNegative}
                  aria-label="Saldo negativo"
                />
                <label htmlFor="adjust-negative">Saldo negativo</label>
              </span>
            }
          >
            {(control) => (
              <Controller
                control={form.control}
                name="balanceCents"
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
          <p className="text-sm" aria-live="polite">
            Ajuste a registrar:{' '}
            <MoneyValue cents={difference} tone={difference === 0 ? 'neutral' : 'auto'} />
          </p>
          <FormField label="Data" error={errors.date?.message} required>
            {(control) => (
              <Input
                {...control}
                type="date"
                min={account.initialBalanceDate}
                max={todayIso()}
                {...form.register('date')}
              />
            )}
          </FormField>
          <FormField label="Motivo" error={errors.reason?.message} required>
            {(control) => (
              <Input
                {...control}
                maxLength={200}
                placeholder="Ex.: conferência com o extrato do banco"
                {...form.register('reason')}
              />
            )}
          </FormField>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => close(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="adjust-form" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : 'Registrar ajuste'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
