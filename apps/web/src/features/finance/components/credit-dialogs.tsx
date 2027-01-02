import { zodResolver } from '@hookform/resolvers/zod';
import {
  formatBRL,
  type InvoiceChargeCreateData,
  invoiceChargeCreateSchema,
  type InvoiceDetail,
  type InvoicePaymentCreateData,
  invoicePaymentCreateSchema,
  type PurchaseAnticipateData,
  type PurchaseAnticipateInput,
  purchaseAnticipateSchema,
  type PurchaseDetail,
  type PurchaseRefundData,
  purchaseRefundSchema,
} from '@opelaris/shared';
import { type ReactNode, useState } from 'react';
import {
  Controller,
  type FieldValues,
  type UseFormReturn,
  useForm,
  useWatch,
} from 'react-hook-form';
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
import { Label } from '@/components/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { FormAlert } from '@/features/auth/components/auth-card';
import { applyApiErrors } from '@/lib/form-errors';
import {
  useAddInvoiceCharge,
  useAdjustInvoice,
  useAnticipatePurchase,
  useCards,
  useCategories,
  usePayInvoice,
  useRefundPurchase,
} from '../api/finance-api';
import { canAnticipate, formatDate, isInvoiceClosed, todayIso } from '../lib/finance-format';
import { AccountSelect, CategorySelect } from './finance-selects';

interface ShellProps<T extends FieldValues> {
  id: string;
  title: string;
  description: ReactNode;
  form: UseFormReturn<T>;
  formError: string | null;
  submitLabel: string;
  onSubmit: () => void;
  onClose: () => void;
  children: ReactNode;
}

function DialogShell<T extends FieldValues>({
  id,
  title,
  description,
  form,
  formError,
  submitLabel,
  onSubmit,
  onClose,
  children,
}: ShellProps<T>) {
  const { isSubmitting } = form.formState;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form
          id={id}
          onSubmit={(event) => {
            event.preventDefault();
            onSubmit();
          }}
          noValidate
          className="grid gap-4"
        >
          <FormAlert message={formError} />
          {children}
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form={id} disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Pagamento total ou parcial da fatura, antes ou depois do fechamento (RF078, UC005, Q-39). */
export function InvoicePaymentDialog({
  invoice,
  onClose,
}: {
  invoice: InvoiceDetail;
  onClose: () => void;
}) {
  const pay = usePayInvoice();
  const cards = useCards();
  const defaultAccount = cards.data?.items.find(
    (card) => card.id === invoice.cardId,
  )?.defaultAccount;
  const early = !isInvoiceClosed(invoice);
  const [mode, setMode] = useState<'total' | 'partial'>('total');
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<InvoicePaymentCreateData>({
    resolver: zodResolver(invoicePaymentCreateSchema),
    values: {
      accountId: defaultAccount && !defaultAccount.archived ? defaultAccount.id : '',
      amountCents: invoice.remainingCents,
      paidOn: todayIso(),
    },
    resetOptions: { keepDirtyValues: true },
  });
  const amountCents = useWatch({ control: form.control, name: 'amountCents' }) as number | null;
  const leftCents = invoice.remainingCents - (amountCents ?? 0);
  const changeMode = (next: typeof mode) => {
    setMode(next);
    form.clearErrors('amountCents');
    form.setValue(
      'amountCents',
      next === 'total' ? invoice.remainingCents : (null as unknown as number),
    );
  };
  const { errors } = form.formState;
  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const result = await pay.mutateAsync({ ...values, invoiceId: invoice.id ?? '' });
      toast.success(result.remainingCents > 0 ? 'Pagamento parcial registrado.' : 'Fatura paga.');
      onClose();
    } catch (error) {
      setFormError(applyApiErrors(error, form.setError, ['accountId', 'amountCents', 'paidOn']));
    }
  });
  return (
    <DialogShell
      id="invoice-payment-form"
      title={early ? 'Antecipar pagamento da fatura' : 'Pagar fatura'}
      description={
        <>
          Restante: <MoneyValue cents={invoice.remainingCents} /> (vence em{' '}
          {formatDate(invoice.dueDate)}). O valor sai do saldo da conta e não vira despesa: as
          compras já foram contadas.
          {early &&
            ` Compras que entrarem até o fechamento, em ${formatDate(invoice.closingDate)}, ficam como novo valor a pagar.`}
        </>
      }
      form={form}
      formError={formError}
      submitLabel={early ? 'Antecipar' : 'Pagar'}
      onSubmit={() => void onSubmit()}
      onClose={onClose}
    >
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
      <div className="grid gap-2">
        <Label id="invoice-payment-mode">Quanto pagar</Label>
        <ToggleGroup
          type="single"
          variant="outline"
          className="w-full"
          aria-labelledby="invoice-payment-mode"
          value={mode}
          onValueChange={(value) => value && changeMode(value as typeof mode)}
        >
          <ToggleGroupItem value="total" className="flex-1">
            Total
          </ToggleGroupItem>
          <ToggleGroupItem value="partial" className="flex-1">
            Parcial
          </ToggleGroupItem>
        </ToggleGroup>
        {mode === 'total' && (
          <p className="text-sm text-muted-foreground">
            Será pago <MoneyValue cents={invoice.remainingCents} className="font-medium" />, tudo o
            que falta nesta fatura.
          </p>
        )}
        {mode === 'total' && errors.amountCents && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {errors.amountCents.message}
          </p>
        )}
      </div>
      {mode === 'partial' && (
        <FormField
          label="Valor"
          error={errors.amountCents?.message}
          description={
            leftCents > 0 && leftCents < invoice.remainingCents
              ? `Ainda faltará ${formatBRL(leftCents)} nesta fatura.`
              : undefined
          }
          required
        >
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
      )}
      <FormField label="Data do pagamento" error={errors.paidOn?.message} required>
        {(control) => (
          <Input {...control} type="date" max={todayIso()} {...form.register('paidOn')} />
        )}
      </FormField>
    </DialogShell>
  );
}

/** Encargo manual: juros, multa, IOF, anuidade (RF080). */
export function InvoiceChargeDialog({
  invoiceId,
  onClose,
}: {
  invoiceId: string;
  onClose: () => void;
}) {
  const add = useAddInvoiceCharge();
  const categories = useCategories();
  const expenses = (categories.data ?? [])
    .filter((item) => item.type === 'expense')
    .flatMap((root) => [root, ...root.children])
    .filter((item) => !item.archived);
  // O segundo é o nome antigo, se o usuário ainda a tiver (Q-40).
  const fees =
    expenses.find((item) => item.name === 'Juros') ??
    expenses.find((item) => item.name === 'Juros e encargos');
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<InvoiceChargeCreateData>({
    resolver: zodResolver(invoiceChargeCreateSchema),
    values: {
      description: '',
      amountCents: undefined as unknown as number,
      categoryId: fees?.id ?? '',
    },
    resetOptions: { keepDirtyValues: true },
  });
  const { errors } = form.formState;
  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await add.mutateAsync({ ...values, invoiceId });
      toast.success('Encargo lançado.');
      onClose();
    } catch (error) {
      setFormError(
        applyApiErrors(error, form.setError, ['description', 'amountCents', 'categoryId']),
      );
    }
  });
  return (
    <DialogShell
      id="invoice-charge-form"
      title="Lançar encargo"
      description="Juros, multa, IOF ou anuidade cobrados nesta fatura."
      form={form}
      formError={formError}
      submitLabel="Lançar"
      onSubmit={() => void onSubmit()}
      onClose={onClose}
    >
      <FormField label="Descrição" error={errors.description?.message} required>
        {(control) => (
          <Input
            {...control}
            maxLength={120}
            placeholder="Ex.: Juros do rotativo"
            {...form.register('description')}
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
    </DialogShell>
  );
}

const invoiceAdjustFormSchema = z.object({
  totalCents: z.number({ message: 'Informe o valor da fatura.' }).int().min(0),
  description: z.string().max(120, 'Use até 120 caracteres.'),
});

/** Ajuste do valor da fatura (Q-36): informa o valor do banco, e a diferença vira um item. */
export function InvoiceAdjustDialog({
  invoice,
  onClose,
}: {
  invoice: InvoiceDetail;
  onClose: () => void;
}) {
  const adjust = useAdjustInvoice();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<z.infer<typeof invoiceAdjustFormSchema>>({
    resolver: zodResolver(invoiceAdjustFormSchema),
    defaultValues: { totalCents: invoice.totalCents, description: '' },
  });
  const { errors } = form.formState;
  const total = useWatch({ control: form.control, name: 'totalCents' });
  const difference = total - invoice.totalCents;
  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    if (difference === 0) {
      setFormError('O valor informado é igual ao atual: não há o que ajustar.');
      return;
    }
    try {
      await adjust.mutateAsync({
        invoiceId: invoice.id ?? '',
        amountCents: difference,
        description: values.description,
      });
      toast.success('Valor da fatura ajustado.');
      onClose();
    } catch (error) {
      setFormError(applyApiErrors(error, form.setError, ['description']));
    }
  });
  return (
    <DialogShell
      id="invoice-adjust-form"
      title="Ajustar valor da fatura"
      description={`Total atual no Opelaris: ${formatBRL(invoice.totalCents)}. A diferença entra na fatura como ajuste e pode ser removida depois.`}
      form={form}
      formError={formError}
      submitLabel="Ajustar"
      onSubmit={() => void onSubmit()}
      onClose={onClose}
    >
      <FormField label="Valor cobrado pelo banco" error={errors.totalCents?.message} required>
        {(control) => (
          <Controller
            control={form.control}
            name="totalCents"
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
        Ajuste a lançar: <MoneyValue cents={difference} className="font-medium" />
      </p>
      <FormField
        label="Motivo"
        error={errors.description?.message}
        description="Opcional. O ajuste fica na categoria Outros."
      >
        {(control) => (
          <Input
            {...control}
            maxLength={120}
            placeholder="Ex.: centavos do parcelamento"
            {...form.register('description')}
          />
        )}
      </FormField>
    </DialogShell>
  );
}

/** Estorno parcial: crédito vinculado na próxima fatura aberta (RF091, RN025). */
export function PurchaseRefundDialog({
  purchase,
  onClose,
}: {
  purchase: PurchaseDetail;
  onClose: () => void;
}) {
  const refund = useRefundPurchase();
  const max = purchase.totalCents - purchase.creditedCents;
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<PurchaseRefundData>({
    resolver: zodResolver(purchaseRefundSchema),
    defaultValues: { amountCents: undefined as unknown as number },
  });
  const { errors } = form.formState;
  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await refund.mutateAsync({ ...values, purchaseId: purchase.id });
      toast.success('Estorno lançado como crédito na fatura.');
      onClose();
    } catch (error) {
      setFormError(applyApiErrors(error, form.setError, ['amountCents']));
    }
  });
  return (
    <DialogShell
      id="purchase-refund-form"
      title="Estornar parte da compra"
      description={
        <>
          O valor vira um crédito na próxima fatura ainda não paga. Máximo:{' '}
          <MoneyValue cents={max} />.
        </>
      }
      form={form}
      formError={formError}
      submitLabel="Estornar"
      onSubmit={() => void onSubmit()}
      onClose={onClose}
    >
      <FormField label="Valor estornado" error={errors.amountCents?.message} required>
        {(control) => (
          <Controller
            control={form.control}
            name="amountCents"
            render={({ field }) => (
              <MoneyInput
                {...control}
                autoFocus
                value={field.value ?? null}
                onValueChange={(cents) => field.onChange(cents)}
              />
            )}
          />
        )}
      </FormField>
    </DialogShell>
  );
}

/** Antecipação feita no banco (RF092, L-5). */
export function PurchaseAnticipateDialog({
  purchase,
  onClose,
}: {
  purchase: PurchaseDetail;
  onClose: () => void;
}) {
  const anticipate = useAnticipatePurchase();
  const future = purchase.installments.filter(canAnticipate).length;
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<PurchaseAnticipateInput, unknown, PurchaseAnticipateData>({
    resolver: zodResolver(purchaseAnticipateSchema),
    defaultValues: { count: future, discountCents: 0 },
  });
  const { errors } = form.formState;
  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await anticipate.mutateAsync({ ...values, purchaseId: purchase.id });
      toast.success('Parcelas antecipadas para a fatura atual.');
      onClose();
    } catch (error) {
      setFormError(applyApiErrors(error, form.setError, ['count', 'discountCents']));
    }
  });
  return (
    <DialogShell
      id="purchase-anticipate-form"
      title="Antecipar parcelas"
      description={`Registre a antecipação feita no banco: as últimas parcelas vão para a fatura atual. Há ${future} parcela(s) futura(s) sem pagamento.`}
      form={form}
      formError={formError}
      submitLabel="Antecipar"
      onSubmit={() => void onSubmit()}
      onClose={onClose}
    >
      <FormField label="Quantas parcelas" error={errors.count?.message} required>
        {(control) => (
          <Input
            {...control}
            type="number"
            inputMode="numeric"
            min={1}
            max={future}
            {...form.register('count', { valueAsNumber: true })}
          />
        )}
      </FormField>
      <FormField
        label="Desconto concedido"
        error={errors.discountCents?.message}
        description="Opcional: entra como crédito na mesma fatura."
      >
        {(control) => (
          <Controller
            control={form.control}
            name="discountCents"
            render={({ field }) => (
              <MoneyInput
                {...control}
                value={field.value ?? null}
                onValueChange={(cents) => field.onChange(cents ?? 0)}
              />
            )}
          />
        )}
      </FormField>
    </DialogShell>
  );
}
