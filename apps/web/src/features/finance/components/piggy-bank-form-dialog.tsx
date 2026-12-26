import { zodResolver } from '@hookform/resolvers/zod';
import {
  type Account,
  type PiggyBank,
  type PiggyBankCreateData,
  type PiggyBankCreateInput,
  piggyBankCreateSchema,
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
import { applyApiErrors } from '@/lib/form-errors';
import { useCreatePiggyBank, useUpdatePiggyBank } from '../api/finance-api';
import { AppearancePicker } from './appearance-picker';

/** Cadastro e edição de cofrinho. A conta não muda depois do cadastro. */
export function PiggyBankFormDialog({
  account,
  piggyBank,
  onClose,
}: {
  account: Pick<Account, 'id' | 'name'>;
  /** Cofrinho em edição; ausente = novo. */
  piggyBank?: PiggyBank;
  onClose: () => void;
}) {
  const create = useCreatePiggyBank();
  const update = useUpdatePiggyBank();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<PiggyBankCreateInput, unknown, PiggyBankCreateData>({
    resolver: zodResolver(piggyBankCreateSchema),
    defaultValues: {
      accountId: account.id,
      name: piggyBank?.name ?? '',
      targetCents: piggyBank?.targetCents ?? null,
      color: piggyBank?.color ?? 'pink',
      icon: piggyBank?.icon ?? 'piggy-bank',
    },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ accountId, ...fields }) => {
    setFormError(null);
    try {
      if (piggyBank) {
        await update.mutateAsync({
          ...fields,
          piggyBankId: piggyBank.id,
          version: piggyBank.version,
        });
        toast.success('Cofrinho atualizado.');
      } else {
        await create.mutateAsync({ ...fields, accountId });
        toast.success('Cofrinho criado.');
      }
      onClose();
    } catch (error) {
      setFormError(applyApiErrors(error, form.setError, ['name', 'targetCents', 'color', 'icon']));
    }
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{piggyBank ? 'Editar cofrinho' : 'Novo cofrinho'}</DialogTitle>
          <DialogDescription>
            O dinheiro guardado continua na conta {account.name}, separado do valor disponível.
          </DialogDescription>
        </DialogHeader>
        <form id="piggy-bank-form" onSubmit={onSubmit} noValidate className="grid gap-4">
          <FormAlert message={formError} />
          <FormField label="Nome" error={errors.name?.message} required>
            {(control) => (
              <Input
                {...control}
                maxLength={60}
                placeholder="Ex.: Viagem de férias"
                {...form.register('name')}
              />
            )}
          </FormField>
          <FormField
            label="Objetivo"
            error={errors.targetCents?.message}
            description="Opcional: quanto você quer juntar."
          >
            {(control) => (
              <Controller
                control={form.control}
                name="targetCents"
                render={({ field }) => (
                  <MoneyInput
                    {...control}
                    value={field.value ?? null}
                    onValueChange={(cents) => field.onChange(cents || null)}
                  />
                )}
              />
            )}
          </FormField>
          <Controller
            control={form.control}
            name="color"
            render={({ field: color }) => (
              <Controller
                control={form.control}
                name="icon"
                render={({ field: icon }) => (
                  <AppearancePicker
                    color={color.value}
                    icon={icon.value}
                    onColorChange={color.onChange}
                    onIconChange={icon.onChange}
                  />
                )}
              />
            )}
          />
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="piggy-bank-form" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : piggyBank ? 'Salvar' : 'Criar cofrinho'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
