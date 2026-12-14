import { zodResolver } from '@hookform/resolvers/zod';
import {
  ACCOUNT_TYPE_LABELS,
  ACCOUNT_TYPES,
  type Account,
  type AccountCreateData,
  type AccountCreateInput,
  accountCreateSchema,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { FormAlert } from '@/features/auth/components/auth-card';
import { applyApiErrors } from '@/lib/form-errors';
import { useCreateAccount, useUpdateAccount } from '../api/finance-api';
import { formatDate, todayIso } from '../lib/finance-format';
import { AppearancePicker } from './appearance-picker';

const FIELDS = [
  'name',
  'type',
  'institution',
  'initialBalanceCents',
  'initialBalanceDate',
  'color',
  'icon',
  'description',
] as const;

interface AccountFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Conta em edição; ausente = nova conta. */
  account?: Account;
}

/** Cadastro e edição de conta (RF012–RF014). Saldo inicial só no cadastro (RF015). */
export function AccountFormDialog({ open, onOpenChange, account }: AccountFormDialogProps) {
  const create = useCreateAccount();
  const update = useUpdateAccount();
  const [formError, setFormError] = useState<string | null>(null);
  const [negative, setNegative] = useState(false);
  const form = useForm<AccountCreateInput, unknown, AccountCreateData>({
    resolver: zodResolver(accountCreateSchema),
    values: account
      ? {
          name: account.name,
          type: account.type,
          institution: account.institution ?? '',
          initialBalanceCents: account.initialBalanceCents,
          initialBalanceDate: account.initialBalanceDate,
          color: account.color,
          icon: account.icon,
          description: account.description ?? '',
        }
      : {
          name: '',
          type: 'checking',
          institution: '',
          initialBalanceCents: 0,
          initialBalanceDate: todayIso(),
          color: 'blue',
          icon: 'landmark',
          description: '',
        },
  });
  const { errors, isSubmitting } = form.formState;

  const close = (next: boolean) => {
    if (!next) {
      form.reset();
      setFormError(null);
      setNegative(false);
    }
    onOpenChange(next);
  };

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      if (account) {
        const { initialBalanceCents: _cents, initialBalanceDate: _date, ...fields } = values;
        await update.mutateAsync({ ...fields, accountId: account.id, version: account.version });
        toast.success('Conta atualizada.');
      } else {
        const cents = Math.abs(values.initialBalanceCents);
        await create.mutateAsync({ ...values, initialBalanceCents: negative ? -cents : cents });
        toast.success('Conta criada.');
      }
      close(false);
    } catch (error) {
      setFormError(applyApiErrors(error, form.setError, FIELDS));
    }
  });

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{account ? 'Editar conta' : 'Nova conta'}</DialogTitle>
          <DialogDescription>
            {account
              ? 'O saldo inicial não muda depois do cadastro. Para corrigir o saldo, use “Ajustar saldo”.'
              : 'Informe quanto havia na conta numa data. Depois, o saldo é calculado pelas movimentações.'}
          </DialogDescription>
        </DialogHeader>
        <form
          id="account-form"
          onSubmit={onSubmit}
          noValidate
          className="grid items-start gap-4 sm:grid-cols-2"
        >
          <div className="sm:col-span-2">
            <FormAlert message={formError} />
          </div>
          <FormField label="Nome" error={errors.name?.message} required className="sm:col-span-2">
            {(control) => <Input {...control} maxLength={60} {...form.register('name')} />}
          </FormField>
          <FormField label="Tipo" error={errors.type?.message} required>
            {(control) => (
              <Controller
                control={form.control}
                name="type"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger {...control} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ACCOUNT_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {ACCOUNT_TYPE_LABELS[type]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            )}
          </FormField>
          <FormField label="Instituição" error={errors.institution?.message}>
            {(control) => (
              <Input
                {...control}
                maxLength={80}
                placeholder="Ex.: Banco do Brasil"
                {...form.register('institution')}
              />
            )}
          </FormField>

          {account ? (
            <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground sm:col-span-2">
              Saldo inicial registrado em {formatDate(account.initialBalanceDate)}.
            </p>
          ) : (
            <>
              <FormField
                label="Saldo inicial"
                error={errors.initialBalanceCents?.message}
                required
                description={
                  <span className="flex items-center gap-2">
                    <Switch
                      id="negative-balance"
                      checked={negative}
                      onCheckedChange={setNegative}
                      aria-label="Saldo negativo"
                    />
                    <label htmlFor="negative-balance">Saldo negativo (conta no vermelho)</label>
                  </span>
                }
              >
                {(control) => (
                  <Controller
                    control={form.control}
                    name="initialBalanceCents"
                    render={({ field }) => (
                      <MoneyInput
                        {...control}
                        value={Math.abs(field.value)}
                        onValueChange={(cents) => field.onChange(cents ?? 0)}
                      />
                    )}
                  />
                )}
              </FormField>
              <FormField label="Data do saldo" error={errors.initialBalanceDate?.message} required>
                {(control) => (
                  <Input
                    {...control}
                    type="date"
                    max={todayIso()}
                    {...form.register('initialBalanceDate')}
                  />
                )}
              </FormField>
            </>
          )}

          <div className="sm:col-span-2">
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
          </div>
          <FormField
            label="Descrição"
            error={errors.description?.message}
            className="sm:col-span-2"
          >
            {(control) => (
              <Textarea {...control} rows={2} maxLength={255} {...form.register('description')} />
            )}
          </FormField>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => close(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="account-form" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : account ? 'Salvar' : 'Criar conta'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
