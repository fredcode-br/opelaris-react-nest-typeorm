import { zodResolver } from '@hookform/resolvers/zod';
import {
  MAX_OCCURRENCES,
  occurrenceDate,
  RECURRENCE_FREQUENCIES,
  RECURRENCE_FREQUENCY_LABELS,
  type RecurrenceCreateData,
  type RecurrenceCreateInput,
  recurrenceCreateSchema,
  type RecurrenceDetail,
} from '@opelaris/shared';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { FormField } from '@/components/form/form-field';
import { MoneyInput } from '@/components/money/money-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { FormAlert } from '@/features/auth/components/auth-card';
import { applyApiErrors } from '@/lib/form-errors';
import { ApiError } from '@/lib/http';
import { useCards, useCreateRecurrence, useUpdateRecurrence } from '../api/finance-api';
import { formatDate, todayIso } from '../lib/finance-format';
import { ConfirmDialog } from './confirm-dialog';
import type { FinanceSheet, PurchaseDraft } from './finance-forms-context';
import { CardSelect, CategorySelect } from './finance-selects';
import { PersonField } from './person-field';
import { RepeatSwitch } from './repeat-switch';
import { SideSheet } from './side-sheet';

const FIELDS = [
  'cardId',
  'description',
  'amountCents',
  'categoryId',
  'frequency',
  'startDate',
  'endDate',
  'maxOccurrences',
  'notes',
  'personId',
] as const;

type EndMode = 'never' | 'date' | 'count';
const END_LABELS: Record<EndMode, string> = {
  never: 'Sem data para acabar',
  date: 'Em uma data',
  count: 'Depois de N cobranças',
};

type Props = { onClose: () => void; onOpen: (sheet: FinanceSheet) => void } & (
  { draft: PurchaseDraft; editing?: never } | { editing: RecurrenceDetail; draft?: never }
);

/** Compra recorrente no cartão (LR010, Q-27). Na edição, muda só as próximas cobranças (RF099). */
export function RecurrenceFormSheet({ draft, editing, onClose, onOpen }: Props) {
  const create = useCreateRecurrence();
  const update = useUpdateRecurrence();
  const [formError, setFormError] = useState<string | null>(null);
  const [overLimit, setOverLimit] = useState<{
    message: string;
    values: RecurrenceCreateData;
  } | null>(null);
  const [endMode, setEndMode] = useState<EndMode>(
    editing?.endDate ? 'date' : editing?.maxOccurrences ? 'count' : 'never',
  );
  const today = todayIso();

  // Na edição, `startDate` é a próxima cobrança.
  const form = useForm<RecurrenceCreateInput, unknown, RecurrenceCreateData>({
    resolver: zodResolver(recurrenceCreateSchema),
    defaultValues: editing
      ? {
          cardId: editing.card.id,
          description: editing.description,
          amountCents: editing.amountCents,
          categoryId: editing.category.id,
          frequency: editing.frequency,
          startDate: editing.nextDate ?? today,
          endDate: editing.endDate,
          maxOccurrences: editing.maxOccurrences,
          notes: editing.notes ?? '',
          personId: editing.person?.id ?? null,
        }
      : {
          cardId: draft.cardId ?? '',
          description: draft.description ?? '',
          amountCents: draft.totalCents ?? (undefined as unknown as number),
          categoryId: draft.categoryId ?? '',
          frequency: 'monthly',
          startDate: draft.date ?? today,
          endDate: null,
          maxOccurrences: null,
          notes: draft.notes ?? '',
          personId: draft.personId ?? null,
        },
  });
  const { errors, isSubmitting } = form.formState;
  const [frequency, startDate] = useWatch({
    control: form.control,
    name: ['frequency', 'startDate'],
  });

  // Com um único cartão ativo, ele já vem escolhido.
  const cards = useCards();
  const active = cards.data?.items.filter((card) => !card.archived);
  const onlyCardId = active?.length === 1 ? active[0]?.id : undefined;
  useEffect(() => {
    if (onlyCardId && !form.getValues('cardId')) form.setValue('cardId', onlyCardId);
  }, [onlyCardId, form]);

  const changeEnd = (mode: EndMode) => {
    setEndMode(mode);
    form.setValue('endDate', mode === 'date' ? '' : null);
    form.setValue('maxOccurrences', mode === 'count' ? 12 : null);
    form.clearErrors(['endDate', 'maxOccurrences']);
  };

  const save = async (values: RecurrenceCreateData) => {
    setFormError(null);
    try {
      if (editing) {
        const { startDate: nextDate, ...fields } = values;
        await update.mutateAsync({
          ...fields,
          nextDate,
          recurrenceId: editing.id,
          version: editing.version,
        });
        toast.success('Próximas cobranças atualizadas.');
      } else {
        const created = await create.mutateAsync(values);
        toast.success(
          created.launchedCount > 0
            ? `Compra recorrente cadastrada: ${created.launchedCount} cobrança(s) já na fatura.`
            : 'Compra recorrente cadastrada.',
        );
      }
      onClose();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'LIMIT_EXCEEDED') {
        setOverLimit({ message: error.message, values });
        return;
      }
      const nextDate =
        error instanceof ApiError ? error.details.find((item) => item.path === 'nextDate') : null;
      if (nextDate) form.setError('startDate', { message: nextDate.message });
      else setFormError(applyApiErrors(error, form.setError, FIELDS));
    }
  };
  const onSubmit = form.handleSubmit((values) => save({ ...values, confirmOverLimit: false }));

  const preview = /^\d{4}-\d{2}-\d{2}$/.test(startDate)
    ? [0, 1, 2].map((index) => formatDate(occurrenceDate(startDate, frequency, index)))
    : [];

  return (
    <SideSheet
      title={editing ? 'Editar compra recorrente' : 'Nova compra recorrente'}
      description={
        editing
          ? 'As mudanças valem para as próximas cobranças. Para mudar uma já lançada, edite a compra dela.'
          : 'Cada cobrança entra na fatura sozinha, na data dela. Até lá, aparece só na previsão e não ocupa o limite.'
      }
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="recurrence-form" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : 'Salvar'}
          </Button>
        </>
      }
    >
      <form
        id="recurrence-form"
        onSubmit={onSubmit}
        noValidate
        className="grid items-start gap-4 sm:grid-cols-2"
      >
        <div className="empty:hidden sm:col-span-2">
          <FormAlert message={formError} />
        </div>
        {!editing && (
          <RepeatSwitch
            checked
            autoFocus
            onChange={() => {
              const values = form.getValues();
              onOpen({
                kind: 'purchase-form',
                draft: {
                  cardId: values.cardId,
                  description: values.description,
                  totalCents: values.amountCents,
                  categoryId: values.categoryId,
                  notes: values.notes,
                  personId: values.personId,
                  date: values.startDate > today ? today : values.startDate,
                },
              });
            }}
          />
        )}
        <FormField label="Cartão" error={errors.cardId?.message} required>
          {(control) => (
            <Controller
              control={form.control}
              name="cardId"
              render={({ field }) => (
                <CardSelect {...control} value={field.value || null} onChange={field.onChange} />
              )}
            />
          )}
        </FormField>
        <FormField label="Valor de cada cobrança" error={errors.amountCents?.message} required>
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
        <FormField label="Descrição" error={errors.description?.message} required>
          {(control) => <Input {...control} maxLength={120} {...form.register('description')} />}
        </FormField>
        <FormField label="Categoria" error={errors.categoryId?.message} required>
          {(control) => (
            <Controller
              control={form.control}
              name="categoryId"
              render={({ field }) => (
                <CategorySelect
                  {...control}
                  type="expense"
                  value={field.value || null}
                  onChange={field.onChange}
                />
              )}
            />
          )}
        </FormField>
        <FormField
          label={editing ? 'Próxima cobrança' : 'Primeira cobrança'}
          error={errors.startDate?.message}
          required
        >
          {(control) => (
            <Input
              {...control}
              type="date"
              min={editing ? today : undefined}
              {...form.register('startDate')}
            />
          )}
        </FormField>
        <FormField label="Repete" error={errors.frequency?.message} required>
          {(control) => (
            <Controller
              control={form.control}
              name="frequency"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger {...control} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {RECURRENCE_FREQUENCIES.map((item) => (
                      <SelectItem key={item} value={item}>
                        {RECURRENCE_FREQUENCY_LABELS[item]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          )}
        </FormField>
        <FormField label="Termina">
          {(control) => (
            <Select value={endMode} onValueChange={(value) => changeEnd(value as EndMode)}>
              <SelectTrigger {...control} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(END_LABELS) as EndMode[]).map((mode) => (
                  <SelectItem key={mode} value={mode}>
                    {END_LABELS[mode]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormField>
        {endMode === 'date' && (
          <FormField label="Data de término" error={errors.endDate?.message} required>
            {(control) => (
              <Input {...control} type="date" min={startDate} {...form.register('endDate')} />
            )}
          </FormField>
        )}
        {endMode === 'count' && (
          <FormField
            label="Total de cobranças"
            error={errors.maxOccurrences?.message}
            required
            description={
              editing && editing.launchedCount > 0
                ? `Contando as ${editing.launchedCount} já lançadas.`
                : undefined
            }
          >
            {(control) => (
              <Input
                {...control}
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_OCCURRENCES}
                {...form.register('maxOccurrences', { valueAsNumber: true })}
              />
            )}
          </FormField>
        )}
        {preview.length > 0 && (
          <p className="rounded-lg bg-muted px-3 py-2 text-sm sm:col-span-2" aria-live="polite">
            Datas: {preview.join(', ')}…
            {!editing && startDate <= today && (
              <span className="block text-muted-foreground">
                As cobranças até hoje são lançadas ao salvar.
              </span>
            )}
          </p>
        )}
        <Controller
          control={form.control}
          name="personId"
          render={({ field }) => (
            <PersonField
              value={field.value ?? null}
              onChange={field.onChange}
              error={errors.personId?.message}
              onLeave={onClose}
              card
            />
          )}
        />
        <FormField label="Observações" error={errors.notes?.message} className="sm:col-span-2">
          {(control) => (
            <Textarea {...control} rows={3} maxLength={1000} {...form.register('notes')} />
          )}
        </FormField>
      </form>

      <ConfirmDialog
        open={Boolean(overLimit)}
        onOpenChange={(open) => !open && setOverLimit(null)}
        title="Compra acima do limite"
        description={overLimit?.message ?? ''}
        confirmLabel="Registrar mesmo assim"
        pending={create.isPending || update.isPending}
        onConfirm={() => {
          if (!overLimit) return;
          const { values } = overLimit;
          setOverLimit(null);
          void save({ ...values, confirmOverLimit: true });
        }}
      />
    </SideSheet>
  );
}
