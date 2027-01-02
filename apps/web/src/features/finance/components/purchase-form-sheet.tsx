import { zodResolver } from '@hookform/resolvers/zod';
import {
  MAX_INSTALLMENTS,
  type PurchaseCreateData,
  type PurchaseCreateInput,
  purchaseCreateSchema,
  type PurchaseDetail,
} from '@opelaris/shared';
import { useEffect, useRef, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { FormField } from '@/components/form/form-field';
import { MoneyInput } from '@/components/money/money-input';
import { MoneyValue } from '@/components/money/money-value';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FormAlert } from '@/features/auth/components/auth-card';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { applyApiErrors } from '@/lib/form-errors';
import { ApiError } from '@/lib/http';
import {
  useCards,
  useCardSchedule,
  useCreatePurchase,
  useUpdatePurchase,
} from '../api/finance-api';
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
  'totalCents',
  'date',
  'installments',
  'categoryId',
  'notes',
  'personId',
  'paidOutsideCount',
] as const;

type Props = { onClose: () => void; onOpen: (sheet: FinanceSheet) => void } & (
  { draft: PurchaseDraft; editing?: never } | { editing: PurchaseDetail; draft?: never }
);

const numberField = { setValueAs: (value: string) => (value === '' ? undefined : Number(value)) };

/** Compra no cartão à vista ou parcelada (UC004); edição respeita parcelas faturadas (Q-17). */
export function PurchaseFormSheet({ draft, editing, onClose, onOpen }: Props) {
  const create = useCreatePurchase();
  const update = useUpdatePurchase();
  const [formError, setFormError] = useState<string | null>(null);
  const [overLimit, setOverLimit] = useState<{
    message: string;
    values: PurchaseCreateData;
  } | null>(null);
  const today = todayIso();
  const locked = editing?.locked ?? false;

  const form = useForm<PurchaseCreateInput, unknown, PurchaseCreateData>({
    resolver: zodResolver(purchaseCreateSchema),
    defaultValues: editing
      ? {
          cardId: editing.card.id,
          description: editing.description,
          totalCents: editing.totalCents,
          date: editing.date,
          installments: editing.installmentsCount,
          categoryId: editing.category.id,
          notes: editing.notes ?? '',
          personId: editing.person?.id ?? null,
          paidOutsideCount: editing.paidOutsideCount,
        }
      : {
          cardId: draft.cardId ?? '',
          description: draft.description ?? '',
          totalCents: draft.totalCents ?? (undefined as unknown as number),
          date: draft.date ?? today,
          installments: draft.installments ?? 1,
          categoryId: draft.categoryId ?? '',
          notes: draft.notes ?? '',
          personId: draft.personId ?? null,
          paidOutsideCount: 0,
        },
  });
  const { errors, isSubmitting, dirtyFields } = form.formState;
  const [cardId, date, installments, totalCents] = useWatch({
    control: form.control,
    name: ['cardId', 'date', 'installments', 'totalCents'],
  });
  const previewQuery = useDebouncedValue({
    date: date || today,
    installments: Number.isInteger(installments) && installments >= 1 ? installments : 1,
    totalCents: totalCents ?? 0,
  });
  const schedule = useCardSchedule(locked ? null : cardId || null, previewQuery);
  const suggestion = schedule.data?.suggestedPaidOutside ?? 0;

  // Com um único cartão ativo, ele já vem escolhido.
  const cards = useCards();
  const onlyCard = cards.data?.items.filter((card) => !card.archived);
  const onlyCardId = onlyCard?.length === 1 ? onlyCard[0]?.id : undefined;
  useEffect(() => {
    if (onlyCardId && !form.getValues('cardId')) form.setValue('cardId', onlyCardId);
  }, [onlyCardId, form]);

  // Q-18: sugere as parcelas já vencidas como "pagas fora do Opelaris", sem sobrescrever o usuário.
  const touchedPaidOutside = useRef(Boolean(editing));
  useEffect(() => {
    if (!touchedPaidOutside.current && !dirtyFields.paidOutsideCount) {
      form.setValue('paidOutsideCount', suggestion);
    }
  }, [suggestion, form, dirtyFields.paidOutsideCount]);
  const showPaidOutside = suggestion > 0 || (editing?.paidOutsideCount ?? 0) > 0;

  const save = async (values: PurchaseCreateData) => {
    setFormError(null);
    try {
      if (editing) {
        await update.mutateAsync({
          ...values,
          purchaseId: editing.id,
          version: editing.version,
        });
        toast.success('Compra atualizada.');
      } else {
        await create.mutateAsync(values);
        toast.success(
          values.installments > 1
            ? `Compra registrada em ${values.installments} parcelas.`
            : 'Compra registrada.',
        );
      }
      onClose();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'LIMIT_EXCEEDED') {
        setOverLimit({ message: error.message, values });
        return;
      }
      setFormError(applyApiErrors(error, form.setError, FIELDS));
    }
  };

  const onSubmit = form.handleSubmit((values) => save({ ...values, confirmOverLimit: false }));
  // Sem mudar total nem quantidade, os valores ajustados de cada parcela são mantidos (Q-37).
  const keepsAmounts =
    editing?.totalCents === totalCents && editing?.installmentsCount === installments;
  const first = schedule.data?.installments[0];
  const last = schedule.data?.installments.at(-1);

  return (
    <SideSheet
      title={editing ? 'Editar compra no cartão' : 'Nova compra no cartão'}
      description={
        locked
          ? 'Esta compra já tem parcela em fatura fechada ou paga: só descrição, categoria, pessoa e observações podem mudar. Para corrigir o resto, cancele e lance de novo.'
          : 'A compra não sai do saldo da conta agora: entra na fatura do cartão.'
      }
      onClose={onClose}
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="purchase-form" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : 'Salvar'}
          </Button>
        </>
      }
    >
      <form
        id="purchase-form"
        onSubmit={onSubmit}
        noValidate
        className="grid items-start gap-4 sm:grid-cols-2"
      >
        <div className="empty:hidden sm:col-span-2">
          <FormAlert message={formError} />
        </div>
        {!editing && (
          <RepeatSwitch
            kind="card"
            checked={false}
            onChange={() => {
              const values = form.getValues();
              onOpen({
                kind: 'recurrence-form',
                draft: {
                  target: 'card',
                  cardId: values.cardId,
                  description: values.description,
                  amountCents: values.totalCents,
                  categoryId: values.categoryId,
                  notes: values.notes,
                  personId: values.personId,
                  date: values.date,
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
                <CardSelect
                  {...control}
                  disabled={locked}
                  value={field.value || null}
                  onChange={field.onChange}
                />
              )}
            />
          )}
        </FormField>
        <FormField label="Valor total" error={errors.totalCents?.message} required>
          {(control) => (
            <Controller
              control={form.control}
              name="totalCents"
              render={({ field }) => (
                <MoneyInput
                  {...control}
                  disabled={locked}
                  autoFocus={!editing && Boolean(draft?.cardId)}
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
                  type="expense"
                  value={field.value || null}
                  onChange={field.onChange}
                />
              )}
            />
          )}
        </FormField>
        <FormField label="Data da compra" error={errors.date?.message} required>
          {(control) => (
            <Input
              {...control}
              type="date"
              max={today}
              readOnly={locked}
              {...form.register('date')}
            />
          )}
        </FormField>
        <FormField
          label="Parcelas"
          error={errors.installments?.message}
          required
          description="1 = à vista."
        >
          {(control) => (
            <Input
              {...control}
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_INSTALLMENTS}
              readOnly={locked}
              {...form.register('installments', numberField)}
            />
          )}
        </FormField>

        {!locked && cardId && schedule.data && first && (
          <div
            className="grid gap-1 rounded-lg bg-muted px-3 py-2 text-sm sm:col-span-2"
            aria-live="polite"
          >
            {installments > 1 && keepsAmounts ? (
              <p>Os valores das parcelas continuam como estão.</p>
            ) : installments > 1 && (totalCents ?? 0) >= installments ? (
              <p>
                {installments}x de{' '}
                <MoneyValue cents={schedule.data.installments.at(-1)?.amountCents ?? 0} />
                {first.amountCents !== last?.amountCents && (
                  <>
                    {' '}
                    (as primeiras com <MoneyValue cents={first.amountCents} />)
                  </>
                )}
              </p>
            ) : null}
            <p>
              {installments > 1 ? '1ª parcela na fatura' : 'Entra na fatura'} com vencimento em{' '}
              <strong>{formatDate(first.dueDate)}</strong>
              {installments > 1 && last && <> · última em {formatDate(last.dueDate)}</>}.
            </p>
            <p className="text-muted-foreground">
              Limite disponível: <MoneyValue cents={schedule.data.availableCents} />
            </p>
          </div>
        )}

        {showPaidOutside && (
          <FormField
            label="Parcelas já pagas fora do Opelaris"
            error={errors.paidOutsideCount?.message}
            className="sm:col-span-2"
            description={
              suggestion > 0
                ? `${suggestion} parcela(s) desta compra já venceram. Elas ficam no histórico, mas fora das faturas e do limite.`
                : 'Ficam no histórico da compra, mas fora das faturas e do limite.'
            }
          >
            {(control) => (
              <Input
                {...control}
                type="number"
                inputMode="numeric"
                min={0}
                max={installments || 1}
                readOnly={locked}
                {...form.register('paidOutsideCount', {
                  ...numberField,
                  onChange: () => {
                    touchedPaidOutside.current = true;
                  },
                })}
              />
            )}
          </FormField>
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
