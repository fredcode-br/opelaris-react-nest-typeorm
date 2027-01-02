import { zodResolver } from '@hookform/resolvers/zod';
import {
  type Transfer,
  type TransferCreateData,
  type TransferCreateInput,
  transferCreateSchema,
} from '@opelaris/shared';
import { CalendarClock } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { FormField } from '@/components/form/form-field';
import { MoneyInput } from '@/components/money/money-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { FormAlert } from '@/features/auth/components/auth-card';
import { applyApiErrors } from '@/lib/form-errors';
import { useCreateTransfer, useUpdateTransfer } from '../api/finance-api';
import { todayIso } from '../lib/finance-format';
import type { TransferDraft } from './finance-forms-context';
import { AccountSelect, CategorySelect } from './finance-selects';
import { SideSheet } from './side-sheet';

const FIELDS = [
  'fromAccountId',
  'toAccountId',
  'amountCents',
  'date',
  'description',
  'notes',
  'feeCents',
  'feeCategoryId',
] as const;

type Props = { onClose: () => void } & (
  { draft: TransferDraft; editing?: never } | { editing: Transfer; draft?: never }
);

/** Transferência entre contas próprias, com tarifa opcional (RF039–RF045, RF049). */
export function TransferFormSheet({ draft, editing, onClose }: Props) {
  const create = useCreateTransfer();
  const update = useUpdateTransfer();
  const [formError, setFormError] = useState<string | null>(null);
  const today = todayIso();
  const initialFee = editing
    ? editing.fee
    : draft.feeCents
      ? { amountCents: draft.feeCents }
      : null;
  const [hasFee, setHasFee] = useState(Boolean(initialFee));

  const form = useForm<TransferCreateInput, unknown, TransferCreateData>({
    resolver: zodResolver(transferCreateSchema),
    defaultValues: editing
      ? {
          fromAccountId: editing.fromAccount.id,
          toAccountId: editing.toAccount.id,
          amountCents: editing.amountCents,
          date: editing.date,
          description: editing.description,
          notes: editing.notes ?? '',
          feeCents: editing.fee?.amountCents ?? null,
          feeCategoryId: editing.fee?.category.id ?? null,
        }
      : {
          fromAccountId: draft.fromAccountId ?? '',
          toAccountId: draft.toAccountId ?? '',
          amountCents: draft.amountCents ?? (undefined as unknown as number),
          date: today,
          description: draft.description ?? '',
          notes: draft.notes ?? '',
          feeCents: draft.feeCents ?? null,
          feeCategoryId: draft.feeCategoryId ?? null,
        },
  });
  const { errors, isSubmitting } = form.formState;
  const date = useWatch({ control: form.control, name: 'date' });
  const completed = editing?.status === 'completed';
  const scheduled = !completed && Boolean(date) && date > today;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const body = {
      ...values,
      feeCents: hasFee ? values.feeCents : null,
      feeCategoryId: hasFee ? values.feeCategoryId : null,
    };
    if (hasFee && !body.feeCents) {
      form.setError('feeCents', { message: 'Informe o valor da tarifa.' });
      return;
    }
    try {
      if (editing) {
        await update.mutateAsync({ ...body, transferId: editing.id, version: editing.version });
        toast.success('Transferência atualizada.');
      } else {
        const result = await create.mutateAsync(body);
        toast.success(
          result.status === 'scheduled' ? 'Transferência agendada.' : 'Transferência registrada.',
        );
      }
      onClose();
    } catch (error) {
      setFormError(applyApiErrors(error, form.setError, FIELDS));
    }
  });

  return (
    <SideSheet
      title={editing ? 'Editar transferência' : 'Nova transferência'}
      description="Transferências movem dinheiro entre as suas contas e não contam como receita nem despesa."
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="transfer-form" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : scheduled ? 'Agendar' : 'Salvar'}
          </Button>
        </>
      }
    >
      <form
        id="transfer-form"
        onSubmit={onSubmit}
        noValidate
        className="grid items-start gap-4 sm:grid-cols-2"
      >
        <div className="sm:col-span-2">
          <FormAlert message={formError} />
        </div>
        <FormField label="De (origem)" error={errors.fromAccountId?.message} required>
          {(control) => (
            <Controller
              control={form.control}
              name="fromAccountId"
              render={({ field }) => (
                <AccountSelect {...control} value={field.value || null} onChange={field.onChange} />
              )}
            />
          )}
        </FormField>
        <FormField label="Para (destino)" error={errors.toAccountId?.message} required>
          {(control) => (
            <Controller
              control={form.control}
              name="toAccountId"
              render={({ field }) => (
                <AccountSelect {...control} value={field.value || null} onChange={field.onChange} />
              )}
            />
          )}
        </FormField>
        <FormField label="Valor" error={errors.amountCents?.message} required>
          {(control) => (
            <Controller
              control={form.control}
              name="amountCents"
              render={({ field }) => (
                <MoneyInput
                  {...control}
                  value={field.value ?? null}
                  onValueChange={(cents) => field.onChange(cents)}
                />
              )}
            />
          )}
        </FormField>
        <FormField label="Data" error={errors.date?.message} required>
          {(control) => (
            <Input
              {...control}
              type="date"
              max={completed ? today : undefined}
              {...form.register('date')}
            />
          )}
        </FormField>
        {scheduled && (
          <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-sm sm:col-span-2">
            <CalendarClock aria-hidden className="mt-0.5 size-4 shrink-0" />
            Data futura: a transferência fica agendada e só altera os saldos quando você confirmar.
          </p>
        )}
        <FormField label="Descrição" error={errors.description?.message} className="sm:col-span-2">
          {(control) => (
            <Input
              {...control}
              maxLength={120}
              placeholder="Ex.: Reserva do mês"
              {...form.register('description')}
            />
          )}
        </FormField>

        <div className="grid gap-3 rounded-lg border p-3 sm:col-span-2">
          <label className="flex items-center gap-3 text-sm font-medium">
            <Switch checked={hasFee} onCheckedChange={setHasFee} />
            Houve tarifa
          </label>
          {hasFee && (
            <div className="grid items-start gap-4 sm:grid-cols-2">
              <FormField
                label="Valor da tarifa"
                error={errors.feeCents?.message}
                required
                description="Registrada como despesa na conta de origem."
              >
                {(control) => (
                  <Controller
                    control={form.control}
                    name="feeCents"
                    render={({ field }) => (
                      <MoneyInput
                        {...control}
                        value={field.value ?? null}
                        onValueChange={field.onChange}
                      />
                    )}
                  />
                )}
              </FormField>
              <FormField
                label="Categoria da tarifa"
                error={errors.feeCategoryId?.message}
                description="Se vazio, usa “Tarifas bancárias”."
              >
                {(control) => (
                  <Controller
                    control={form.control}
                    name="feeCategoryId"
                    render={({ field }) => (
                      <CategorySelect
                        {...control}
                        creatable
                        type="expense"
                        value={field.value ?? null}
                        onChange={field.onChange}
                      />
                    )}
                  />
                )}
              </FormField>
            </div>
          )}
        </div>

        <FormField label="Observações" error={errors.notes?.message} className="sm:col-span-2">
          {(control) => (
            <Textarea {...control} rows={3} maxLength={1000} {...form.register('notes')} />
          )}
        </FormField>
      </form>
    </SideSheet>
  );
}
