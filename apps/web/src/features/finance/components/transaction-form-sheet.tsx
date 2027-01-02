import { zodResolver } from '@hookform/resolvers/zod';
import {
  MAX_TRANSACTION_INSTALLMENTS,
  type TransactionCreateData,
  type TransactionCreateInput,
  transactionCreateSchema,
  type TransactionDetail,
} from '@opelaris/shared';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { FormField } from '@/components/form/form-field';
import { MoneyInput } from '@/components/money/money-input';
import { MoneyValue } from '@/components/money/money-value';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { FormAlert } from '@/features/auth/components/auth-card';
import { applyApiErrors } from '@/lib/form-errors';
import { useCreateTransaction, useUpdateTransaction } from '../api/finance-api';
import { formatDate, todayIso } from '../lib/finance-format';
import type { FinanceSheet, TransactionDraft } from './finance-forms-context';
import { AccountSelect, CategorySelect } from './finance-selects';
import { InstallmentPreview } from './installment-preview';
import { PersonField } from './person-field';
import { RecurrenceNotice } from './recurrence-notice';
import { RepeatSwitch } from './repeat-switch';
import { SideSheet } from './side-sheet';

const FIELDS = [
  'type',
  'description',
  'amountCents',
  'categoryId',
  'accountId',
  'date',
  'dueDate',
  'notes',
  'personId',
  'settledOn',
  'installment.current',
  'installment.count',
] as const;

type Props = { onClose: () => void; onOpen: (sheet: FinanceSheet) => void } & (
  { draft: TransactionDraft; editing?: never } | { editing: TransactionDetail; draft?: never }
);

/** Nova receita/despesa, duplicação (RF035) ou edição com recálculo pelo ledger (Q-15). */
export function TransactionFormSheet({ draft, editing, onClose, onOpen }: Props) {
  const create = useCreateTransaction();
  const update = useUpdateTransaction();
  const [formError, setFormError] = useState<string | null>(null);
  const [settleNow, setSettleNow] = useState(draft?.settled ?? false);
  const today = todayIso();
  /** Receita de compras no cartão (Q-32): só conta, categoria e observações mudam aqui. */
  const fromCard = Boolean(editing?.cardId);

  const form = useForm<TransactionCreateInput, unknown, TransactionCreateData>({
    resolver: zodResolver(transactionCreateSchema),
    defaultValues: editing
      ? {
          type: editing.type,
          description: editing.description,
          amountCents: editing.amountCents,
          categoryId: editing.category.id,
          accountId: editing.account.id,
          date: editing.date,
          dueDate: editing.dueDate,
          notes: editing.notes ?? '',
          personId: editing.person?.id ?? null,
          settledOn: null,
          installment: null,
        }
      : {
          type: draft.type,
          description: draft.description ?? '',
          amountCents: draft.amountCents ?? (undefined as unknown as number),
          categoryId: draft.categoryId ?? '',
          accountId: draft.accountId ?? '',
          date: draft.date ?? today,
          dueDate: draft.date ?? today,
          notes: draft.notes ?? '',
          personId: draft.personId ?? null,
          settledOn: draft.settled ? today : null,
          installment: null,
        },
  });
  const { errors, isSubmitting } = form.formState;
  const [type, plan, amountCents, dueDate] = useWatch({
    control: form.control,
    name: ['type', 'installment', 'amountCents', 'dueDate'],
  });
  const noun = type === 'income' ? 'receita' : 'despesa';
  const paidWord = type === 'income' ? 'recebida' : 'paga';

  /** Parcelado, cada parcela tem uma data só: a do vencimento. */
  const togglePlan = (checked: boolean) => {
    form.setValue(
      'installment',
      checked
        ? { current: 1, count: undefined as unknown as number, amountIs: 'installment' }
        : null,
    );
    if (checked) form.setValue('date', form.getValues('dueDate'));
    form.clearErrors(['installment', 'date', 'amountCents']);
  };
  const currentNumber = plan && plan.current >= 1 ? plan.current : null;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      if (editing) {
        const { type: _type, settledOn: _settled, installment: _plan, ...fields } = values;
        await update.mutateAsync({
          ...fields,
          transactionId: editing.id,
          version: editing.version,
        });
        toast.success('Lançamento atualizado.');
      } else {
        await create.mutateAsync({ ...values, settledOn: settleNow ? values.settledOn : null });
        const name = type === 'income' ? 'Receita' : 'Despesa';
        toast.success(
          values.installment
            ? `${name} parcelada registrada: da parcela ${values.installment.current} à ${values.installment.count}, a partir de ${formatDate(values.dueDate)}.`
            : `${name} registrada.`,
        );
      }
      onClose();
    } catch (error) {
      setFormError(applyApiErrors(error, form.setError, FIELDS));
    }
  });

  return (
    <SideSheet
      title={editing ? `Editar ${noun}` : `Nova ${noun}`}
      description={
        fromCard
          ? 'Soma as compras da pessoa na fatura: aqui só mudam conta, categoria e observações.'
          : editing && editing.settledCents > 0
            ? 'Os pagamentos já feitos são recalculados no saldo automaticamente.'
            : undefined
      }
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="transaction-form" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : 'Salvar'}
          </Button>
        </>
      }
    >
      <form
        id="transaction-form"
        onSubmit={onSubmit}
        noValidate
        className="grid items-start gap-4 sm:grid-cols-2"
      >
        <div className="sm:col-span-2">
          <FormAlert message={formError} />
        </div>
        {!editing && (
          <div className="sm:col-span-2">
            <Controller
              control={form.control}
              name="type"
              render={({ field }) => (
                <ToggleGroup
                  type="single"
                  variant="outline"
                  className="w-full"
                  aria-label="Tipo de lançamento"
                  value={field.value}
                  onValueChange={(value) => {
                    if (!value) return;
                    field.onChange(value);
                    form.setValue('categoryId', '');
                  }}
                >
                  <ToggleGroupItem value="expense" className="flex-1">
                    Despesa
                  </ToggleGroupItem>
                  <ToggleGroupItem value="income" className="flex-1">
                    Receita
                  </ToggleGroupItem>
                </ToggleGroup>
              )}
            />
          </div>
        )}
        {editing?.recurrenceId && (
          <RecurrenceNotice recurrenceId={editing.recurrenceId} onOpen={onOpen} />
        )}
        {!editing && (
          <RepeatSwitch
            kind={type}
            checked={false}
            onChange={() => {
              const values = form.getValues();
              onOpen({
                kind: 'recurrence-form',
                draft: {
                  target: 'account',
                  type: values.type,
                  accountId: values.accountId,
                  description: values.description,
                  amountCents: values.amountCents,
                  categoryId: values.categoryId,
                  notes: values.notes,
                  personId: values.personId,
                  date: values.dueDate,
                  pastSettled: settleNow,
                },
              });
            }}
          />
        )}
        {!editing && (
          <div className="grid gap-3 rounded-lg border px-3 py-2 sm:col-span-2">
            <div className="flex items-center gap-3">
              <Switch
                id="installment-switch"
                checked={Boolean(plan)}
                onCheckedChange={togglePlan}
                aria-describedby="installment-switch-hint"
              />
              <div>
                <Label htmlFor="installment-switch">
                  {type === 'income' ? 'Receita parcelada' : 'Despesa parcelada'}
                </Label>
                <p id="installment-switch-hint" className="text-xs text-muted-foreground">
                  Uma parcela por mês. Dá para começar no meio, como na 3 de 6.
                </p>
              </div>
            </div>
            {plan && (
              <div className="grid items-start gap-4 pb-1 sm:grid-cols-2">
                <FormField
                  label="Parcela atual"
                  error={errors.installment?.current?.message}
                  required
                >
                  {(control) => (
                    <Input
                      {...control}
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={MAX_TRANSACTION_INSTALLMENTS}
                      {...form.register('installment.current', { valueAsNumber: true })}
                    />
                  )}
                </FormField>
                <FormField
                  label="Total de parcelas"
                  error={errors.installment?.count?.message}
                  required
                >
                  {(control) => (
                    <Input
                      {...control}
                      type="number"
                      inputMode="numeric"
                      min={2}
                      max={MAX_TRANSACTION_INSTALLMENTS}
                      {...form.register('installment.count', { valueAsNumber: true })}
                    />
                  )}
                </FormField>
                <Controller
                  control={form.control}
                  name="installment.amountIs"
                  render={({ field }) => (
                    <ToggleGroup
                      type="single"
                      variant="outline"
                      className="w-full sm:col-span-2"
                      aria-label="O valor informado é"
                      value={field.value}
                      onValueChange={(value) => value && field.onChange(value)}
                    >
                      <ToggleGroupItem value="installment" className="flex-1">
                        Valor da parcela
                      </ToggleGroupItem>
                      <ToggleGroupItem value="total" className="flex-1">
                        Valor total
                      </ToggleGroupItem>
                    </ToggleGroup>
                  )}
                />
              </div>
            )}
          </div>
        )}
        {editing?.installment && (
          <p className="rounded-lg border p-3 text-sm sm:col-span-2">
            Parcela {editing.installment.number} de {editing.installment.count}. As mudanças valem
            só para ela.
          </p>
        )}
        <FormField
          label={plan ? (plan.amountIs === 'total' ? 'Valor total' : 'Valor da parcela') : 'Valor'}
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
                  autoFocus={!editing}
                  disabled={fromCard}
                  value={field.value ?? null}
                  onValueChange={(cents) => field.onChange(cents)}
                />
              )}
            />
          )}
        </FormField>
        <FormField label="Descrição" error={errors.description?.message} required>
          {(control) => (
            <Input
              {...control}
              readOnly={fromCard}
              maxLength={120}
              {...form.register('description')}
            />
          )}
        </FormField>
        <FormField label="Categoria" error={errors.categoryId?.message} required>
          {(control) => (
            <Controller
              control={form.control}
              name="categoryId"
              render={({ field }) => (
                <CategorySelect
                  {...control}
                  creatable
                  type={type}
                  value={field.value || null}
                  onChange={field.onChange}
                />
              )}
            />
          )}
        </FormField>
        <FormField label="Conta" error={errors.accountId?.message} required>
          {(control) => (
            <Controller
              control={form.control}
              name="accountId"
              render={({ field }) => (
                <AccountSelect {...control} value={field.value || null} onChange={field.onChange} />
              )}
            />
          )}
        </FormField>
        {!plan && (
          <FormField label="Data" error={errors.date?.message} required>
            {(control) => (
              <Input {...control} readOnly={fromCard} type="date" {...form.register('date')} />
            )}
          </FormField>
        )}
        <FormField
          label={currentNumber ? `Vencimento da parcela ${currentNumber}` : 'Vencimento'}
          error={errors.dueDate?.message}
          className={plan ? 'sm:col-span-2' : undefined}
          required
        >
          {(control) => (
            <Input
              {...control}
              readOnly={fromCard}
              type="date"
              {...form.register('dueDate', {
                onChange: (event: { target: { value: string } }) => {
                  if (form.getValues('installment')) form.setValue('date', event.target.value);
                },
              })}
            />
          )}
        </FormField>
        {plan && (
          <InstallmentPreview type={type} plan={plan} amountCents={amountCents} dueDate={dueDate} />
        )}

        {editing ? (
          editing.settledCents > 0 && (
            <p className="rounded-lg bg-muted px-3 py-2 text-sm sm:col-span-2">
              Já {paidWord}: <MoneyValue cents={editing.settledCents} />. O valor não pode ficar
              abaixo disso.
            </p>
          )
        ) : (
          <div className="grid gap-3 rounded-lg border p-3 sm:col-span-2">
            <label className="flex items-center gap-3 text-sm font-medium">
              <Switch
                checked={settleNow}
                onCheckedChange={(checked) => {
                  setSettleNow(checked);
                  form.setValue('settledOn', checked ? today : null);
                }}
              />
              {currentNumber
                ? `A parcela ${currentNumber} já foi ${paidWord}`
                : `Já foi ${paidWord}`}
            </label>
            {settleNow && (
              <FormField
                label={type === 'income' ? 'Data do recebimento' : 'Data do pagamento'}
                error={errors.settledOn?.message}
                required
              >
                {(control) => (
                  <Input
                    {...control}
                    type="date"
                    max={today}
                    {...form.register('settledOn', {
                      setValueAs: (value: string) => value || null,
                    })}
                  />
                )}
              </FormField>
            )}
          </div>
        )}

        {!fromCard && (
          <Controller
            control={form.control}
            name="personId"
            render={({ field }) => (
              <PersonField
                value={field.value ?? null}
                onChange={field.onChange}
                error={errors.personId?.message}
                onLeave={onClose}
              />
            )}
          />
        )}
        <FormField label="Observações" error={errors.notes?.message} className="sm:col-span-2">
          {(control) => (
            <Textarea {...control} rows={3} maxLength={1000} {...form.register('notes')} />
          )}
        </FormField>
      </form>
    </SideSheet>
  );
}
