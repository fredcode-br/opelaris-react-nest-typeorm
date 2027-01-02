import { zodResolver } from '@hookform/resolvers/zod';
import {
  DEFAULT_MONTHS_AHEAD,
  MAX_MONTHS_AHEAD,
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
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { FormAlert } from '@/features/auth/components/auth-card';
import { applyApiErrors } from '@/lib/form-errors';
import { ApiError } from '@/lib/http';
import { useCards, useCreateRecurrence, useUpdateRecurrence } from '../api/finance-api';
import { formatDate, todayIso } from '../lib/finance-format';
import { ConfirmDialog } from './confirm-dialog';
import type { FinanceSheet, RecurrenceDraft } from './finance-forms-context';
import { AccountSelect, CardSelect, CategorySelect } from './finance-selects';
import { PersonField } from './person-field';
import { type RepeatKind, RepeatSwitch } from './repeat-switch';
import { SideSheet } from './side-sheet';

const FIELDS = [
  'cardId',
  'accountId',
  'description',
  'amountCents',
  'categoryId',
  'frequency',
  'startDate',
  'endDate',
  'maxOccurrences',
  'monthsAhead',
  'notes',
  'personId',
] as const;

type EndMode = 'never' | 'date' | 'count';
const END_MODES: EndMode[] = ['never', 'date', 'count'];

/** Textos conforme o destino: cartão, despesa ou receita em conta. */
const TEXTS = {
  card: {
    noun: 'compra recorrente',
    created: 'Compra recorrente cadastrada.',
    amount: 'Valor de cada cobrança',
    first: 'Primeira cobrança',
    next: 'Próxima cobrança',
    count: 'Depois de N cobranças',
    total: 'Total de cobranças',
    about:
      'Cada cobrança entra na fatura sozinha, na data dela. Até lá, aparece só na previsão e não ocupa o limite.',
    editing:
      'As mudanças valem para as próximas cobranças. Para mudar uma já lançada, edite a compra dela.',
  },
  expense: {
    noun: 'despesa recorrente',
    created: 'Despesa recorrente cadastrada. Os próximos meses já estão nas movimentações.',
    amount: 'Valor de cada vez',
    first: 'Primeiro vencimento',
    next: 'Próximo vencimento',
    count: 'Depois de N vezes',
    total: 'Total de vezes',
    about:
      'Os próximos meses já ficam pendentes nas movimentações. O saldo só muda quando você marca cada uma como paga.',
    editing:
      'As mudanças valem do próximo vencimento em diante, menos para os que você já pagou ou mudou. Para mudar um só, edite o lançamento dele.',
  },
  income: {
    noun: 'receita recorrente',
    created: 'Receita recorrente cadastrada. Os próximos meses já estão nas movimentações.',
    amount: 'Valor de cada vez',
    first: 'Primeiro recebimento',
    next: 'Próximo recebimento',
    count: 'Depois de N vezes',
    total: 'Total de vezes',
    about:
      'Os próximos meses já ficam pendentes nas movimentações. O saldo só muda quando você marca cada uma como recebida.',
    editing:
      'As mudanças valem do próximo recebimento em diante, menos para os que você já recebeu ou mudou. Para mudar um só, edite o lançamento dele.',
  },
} satisfies Record<RepeatKind, Record<string, string>>;

type Props = { onClose: () => void; onOpen: (sheet: FinanceSheet) => void } & (
  { draft: RecurrenceDraft; editing?: never } | { editing: RecurrenceDetail; draft?: never }
);

/** Recorrência no cartão (Q-27) ou numa conta (Q-33). Na edição, muda só as próximas (RF099). */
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
  const [onCard, setOnCard] = useState(editing ? editing.card !== null : draft.target === 'card');
  const today = todayIso();

  // Na edição, `startDate` é a próxima cobrança.
  const form = useForm<RecurrenceCreateInput, unknown, RecurrenceCreateData>({
    resolver: zodResolver(recurrenceCreateSchema),
    defaultValues: editing
      ? {
          type: editing.type,
          cardId: editing.card?.id ?? null,
          accountId: editing.account?.id ?? null,
          description: editing.description,
          amountCents: editing.amountCents,
          categoryId: editing.category.id,
          frequency: editing.frequency,
          startDate: editing.nextDate ?? today,
          endDate: editing.endDate,
          maxOccurrences: editing.maxOccurrences,
          monthsAhead: editing.monthsAhead,
          notes: editing.notes ?? '',
          personId: editing.person?.id ?? null,
        }
      : {
          type: draft.type ?? 'expense',
          cardId: draft.target === 'card' ? (draft.cardId ?? '') : null,
          accountId: draft.target === 'account' ? (draft.accountId ?? '') : null,
          description: draft.description ?? '',
          amountCents: draft.amountCents ?? (undefined as unknown as number),
          categoryId: draft.categoryId ?? '',
          frequency: 'monthly',
          startDate: draft.date ?? today,
          endDate: null,
          maxOccurrences: null,
          monthsAhead: DEFAULT_MONTHS_AHEAD,
          notes: draft.notes ?? '',
          personId: draft.personId ?? null,
          pastSettled: draft.pastSettled ?? false,
        },
  });
  const { errors, isSubmitting } = form.formState;
  const [frequency, startDate, type = 'expense'] = useWatch({
    control: form.control,
    name: ['frequency', 'startDate', 'type'],
  });
  const kind: RepeatKind = onCard ? 'card' : type;
  const texts = TEXTS[kind];
  const settledWord = type === 'income' ? 'recebida' : 'paga';

  // Com um único cartão ativo, ele já vem escolhido.
  const cards = useCards();
  const active = cards.data?.items.filter((card) => !card.archived);
  const onlyCardId = active?.length === 1 ? active[0]?.id : undefined;
  useEffect(() => {
    if (onCard && onlyCardId && !form.getValues('cardId')) form.setValue('cardId', onlyCardId);
  }, [onCard, onlyCardId, form]);

  const changeKind = (next: RepeatKind) => {
    const nextType = next === 'income' ? 'income' : 'expense';
    if (nextType !== type) form.setValue('categoryId', '');
    form.setValue('type', nextType);
    setOnCard(next === 'card');
    if (onCard !== (next === 'card')) {
      form.setValue('cardId', next === 'card' ? '' : null);
      form.setValue('accountId', next === 'card' ? null : '');
    }
    form.clearErrors(['cardId', 'accountId', 'categoryId']);
  };

  /** Volta ao lançamento único, com o que já foi digitado. */
  const openSingle = () => {
    const values = form.getValues();
    const common = {
      description: values.description,
      categoryId: values.categoryId,
      notes: values.notes,
      personId: values.personId,
    };
    if (onCard) {
      onOpen({
        kind: 'purchase-form',
        draft: {
          ...common,
          cardId: values.cardId,
          totalCents: values.amountCents,
          date: values.startDate > today ? today : values.startDate,
        },
      });
    } else {
      onOpen({
        kind: 'transaction-form',
        draft: {
          ...common,
          type,
          accountId: values.accountId,
          amountCents: values.amountCents,
          date: values.startDate,
          settled: values.pastSettled,
        },
      });
    }
  };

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
        const { startDate: nextDate, type: _type, pastSettled: _settled, ...fields } = values;
        await update.mutateAsync({
          ...fields,
          nextDate,
          recurrenceId: editing.id,
          version: editing.version,
        });
        toast.success(onCard ? 'Próximas cobranças atualizadas.' : 'Recorrência atualizada.');
      } else {
        const created = await create.mutateAsync(values);
        toast.success(
          onCard && created.launchedCount > 0
            ? `Compra recorrente cadastrada: ${created.launchedCount} cobrança(s) já na fatura.`
            : texts.created,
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
      title={`${editing ? 'Editar' : 'Nova'} ${texts.noun}`}
      description={editing ? texts.editing : texts.about}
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
          <>
            <ToggleGroup
              type="single"
              variant="outline"
              className="w-full sm:col-span-2"
              aria-label="Tipo de recorrência"
              value={kind}
              onValueChange={(value) => value && changeKind(value as RepeatKind)}
            >
              <ToggleGroupItem value="expense" className="flex-1">
                Despesa
              </ToggleGroupItem>
              <ToggleGroupItem value="income" className="flex-1">
                Receita
              </ToggleGroupItem>
              <ToggleGroupItem value="card" className="flex-1">
                No cartão
              </ToggleGroupItem>
            </ToggleGroup>
            <RepeatSwitch kind={kind} checked autoFocus onChange={openSingle} />
          </>
        )}
        {onCard ? (
          <FormField key="card" label="Cartão" error={errors.cardId?.message} required>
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
        ) : (
          <FormField key="account" label="Conta" error={errors.accountId?.message} required>
            {(control) => (
              <Controller
                control={form.control}
                name="accountId"
                render={({ field }) => (
                  <AccountSelect
                    {...control}
                    value={field.value || null}
                    onChange={field.onChange}
                  />
                )}
              />
            )}
          </FormField>
        )}
        <FormField label={texts.amount} error={errors.amountCents?.message} required>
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
                  creatable
                  type={type}
                  value={field.value || null}
                  onChange={field.onChange}
                />
              )}
            />
          )}
        </FormField>
        <FormField
          label={editing ? texts.next : texts.first}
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
                {END_MODES.map((mode) => (
                  <SelectItem key={mode} value={mode}>
                    {mode === 'count'
                      ? texts.count
                      : mode === 'date'
                        ? 'Em uma data'
                        : 'Sem data para acabar'}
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
            label={texts.total}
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
        {!onCard && (
          <FormField
            label="Meses à frente"
            error={errors.monthsAhead?.message}
            required
            description="Quantos meses já ficam lançados. Se acabar antes, vale o término."
          >
            {(control) => (
              <Input
                {...control}
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_MONTHS_AHEAD}
                {...form.register('monthsAhead', { valueAsNumber: true })}
              />
            )}
          </FormField>
        )}
        {preview.length > 0 && (
          <p className="rounded-lg bg-muted px-3 py-2 text-sm sm:col-span-2" aria-live="polite">
            Datas: {preview.join(', ')}…
            {!editing && onCard && startDate <= today && (
              <span className="block text-muted-foreground">
                As cobranças até hoje são lançadas ao salvar.
              </span>
            )}
          </p>
        )}
        {!editing && !onCard && startDate <= today && (
          <label className="flex items-center gap-3 rounded-lg border p-3 text-sm font-medium sm:col-span-2">
            <Controller
              control={form.control}
              name="pastSettled"
              render={({ field }) => (
                <Switch checked={field.value ?? false} onCheckedChange={field.onChange} />
              )}
            />
            {startDate === today
              ? `A de hoje já foi ${settledWord}`
              : `As que venceram até hoje já foram ${settledWord}s`}
          </label>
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
              card={onCard}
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
