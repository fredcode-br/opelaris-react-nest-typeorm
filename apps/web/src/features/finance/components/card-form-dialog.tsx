import { zodResolver } from '@hookform/resolvers/zod';
import {
  CARD_BRAND_LABELS,
  CARD_BRANDS,
  type Card,
  type CardCreateData,
  type CardCreateInput,
  cardCreateSchema,
  type CycleChangeScope,
} from '@opelaris/shared';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { FormField } from '@/components/form/form-field';
import { MoneyInput } from '@/components/money/money-input';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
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
import { useCreateCard, useUpdateCard } from '../api/finance-api';
import { formatDate } from '../lib/finance-format';
import { AppearancePicker } from './appearance-picker';
import { AccountSelect } from './finance-selects';

const FIELDS = [
  'name',
  'institution',
  'brand',
  'limitCents',
  'closingDay',
  'dueDay',
  'defaultAccountId',
  'color',
  'icon',
  'description',
] as const;

interface CardFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Cartão em edição; ausente = novo cartão. */
  card?: Card;
}

const dayField = { setValueAs: (value: string) => (value === '' ? undefined : Number(value)) };

/**
 * Cadastro e edição de cartão (RF063, RF064). Nunca pede número, CVV ou senha (RF071).
 * Mudança de fechamento/vencimento pergunta quando passa a valer (Q-16).
 */
export function CardFormDialog({ open, onOpenChange, card }: CardFormDialogProps) {
  const create = useCreateCard();
  const update = useUpdateCard();
  const [formError, setFormError] = useState<string | null>(null);
  const [cycleChange, setCycleChange] = useState<CycleChangeScope | null>(null);
  const [cycleError, setCycleError] = useState<string | null>(null);
  const form = useForm<CardCreateInput, unknown, CardCreateData>({
    resolver: zodResolver(cardCreateSchema),
    values: card
      ? {
          name: card.name,
          institution: card.institution ?? '',
          brand: card.brand,
          limitCents: card.limitCents,
          closingDay: card.closingDay,
          dueDay: card.dueDay,
          defaultAccountId: card.defaultAccount?.id ?? null,
          color: card.color,
          icon: card.icon,
          description: card.description ?? '',
        }
      : {
          name: '',
          institution: '',
          brand: 'mastercard',
          limitCents: undefined as unknown as number,
          closingDay: undefined as unknown as number,
          dueDay: undefined as unknown as number,
          defaultAccountId: null,
          color: 'violet',
          icon: 'credit-card',
          description: '',
        },
  });
  const { errors, isSubmitting } = form.formState;
  const [closingDay, dueDay] = useWatch({ control: form.control, name: ['closingDay', 'dueDay'] });
  const cycleChanged =
    Boolean(card) && (closingDay !== card?.closingDay || dueDay !== card?.dueDay);
  const correctionHint =
    'Todas as parcelas vão para a fatura certa, inclusive em faturas fechadas. Pagamentos ficam na fatura do mesmo mês de vencimento, cujo total pode mudar. Parcelas que já tinham vencido quando você cadastrou a compra contam como pagas fora do Opelaris.';

  const close = (next: boolean) => {
    if (!next) {
      form.reset();
      setFormError(null);
      setCycleChange(null);
      setCycleError(null);
    }
    onOpenChange(next);
  };

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    setCycleError(null);
    if (cycleChanged && !cycleChange) {
      setCycleError('Escolha quando a mudança passa a valer.');
      document.getElementById('cycle-current')?.focus();
      return;
    }
    try {
      if (card) {
        await update.mutateAsync({
          ...values,
          cycleChange: cycleChanged || cycleChange === 'correction' ? cycleChange : null,
          cardId: card.id,
          version: card.version,
        });
        toast.success('Cartão atualizado.');
      } else {
        await create.mutateAsync(values);
        toast.success('Cartão cadastrado.');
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
          <DialogTitle>{card ? 'Editar cartão' : 'Novo cartão'}</DialogTitle>
          <DialogDescription>
            Não pedimos número, código de segurança nem senha do cartão.
          </DialogDescription>
        </DialogHeader>
        <form
          id="card-form"
          onSubmit={onSubmit}
          noValidate
          className="grid items-start gap-4 sm:grid-cols-2"
        >
          <div className="sm:col-span-2">
            <FormAlert message={formError} />
          </div>
          <FormField label="Nome" error={errors.name?.message} required>
            {(control) => (
              <Input
                {...control}
                maxLength={60}
                placeholder="Ex.: Cartão roxo"
                {...form.register('name')}
              />
            )}
          </FormField>
          <FormField label="Instituição" error={errors.institution?.message}>
            {(control) => (
              <Input
                {...control}
                maxLength={80}
                placeholder="Ex.: Nubank"
                {...form.register('institution')}
              />
            )}
          </FormField>
          <FormField label="Bandeira" error={errors.brand?.message} required>
            {(control) => (
              <Controller
                control={form.control}
                name="brand"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger {...control} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CARD_BRANDS.map((brand) => (
                        <SelectItem key={brand} value={brand}>
                          {CARD_BRAND_LABELS[brand]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            )}
          </FormField>
          <FormField label="Limite" error={errors.limitCents?.message} required>
            {(control) => (
              <Controller
                control={form.control}
                name="limitCents"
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
          <FormField
            label="Dia de fechamento"
            error={errors.closingDay?.message}
            required
            description="Compras nesse dia já entram na fatura seguinte."
          >
            {(control) => (
              <Input
                {...control}
                type="number"
                inputMode="numeric"
                min={1}
                max={31}
                {...form.register('closingDay', dayField)}
              />
            )}
          </FormField>
          <FormField label="Dia de vencimento" error={errors.dueDay?.message} required>
            {(control) => (
              <Input
                {...control}
                type="number"
                inputMode="numeric"
                min={1}
                max={31}
                {...form.register('dueDay', dayField)}
              />
            )}
          </FormField>

          {cycleChanged && card && (
            <fieldset className="grid gap-2 rounded-lg border p-3 sm:col-span-2">
              <legend id="cycle-legend" className="px-1 text-sm font-medium">
                Quando a mudança passa a valer?<span className="text-destructive">*</span>
              </legend>
              <RadioGroup
                value={cycleChange ?? ''}
                onValueChange={(value) => {
                  setCycleChange(value as CycleChangeScope);
                  setCycleError(null);
                }}
                aria-labelledby="cycle-legend"
                aria-invalid={Boolean(cycleError)}
                aria-describedby={cycleError ? 'cycle-error' : undefined}
              >
                <div className="flex items-start gap-2">
                  <RadioGroupItem value="current" id="cycle-current" className="mt-0.5" />
                  <Label htmlFor="cycle-current" className="font-normal">
                    Já na fatura atual (hoje ela fecha em{' '}
                    {formatDate(card.currentInvoice.closingDate)}); as compras são redistribuídas
                    pelo novo fechamento.
                  </Label>
                </div>
                <div className="flex items-start gap-2">
                  <RadioGroupItem value="next" id="cycle-next" className="mt-0.5" />
                  <Label htmlFor="cycle-next" className="font-normal">
                    Só a partir da próxima fatura; a atual continua fechando em{' '}
                    {formatDate(card.currentInvoice.closingDate)}.
                  </Label>
                </div>
                <div className="flex items-start gap-2">
                  <RadioGroupItem value="correction" id="cycle-correction" className="mt-0.5" />
                  <Label htmlFor="cycle-correction" className="font-normal">
                    Corrigir o cadastro: sempre foi assim; recalcular também as compras antigas.
                  </Label>
                </div>
              </RadioGroup>
              <p className="text-xs text-muted-foreground">
                {cycleChange === 'correction' ? correctionHint : 'Faturas já fechadas não mudam.'}
              </p>
              {cycleError && (
                <p id="cycle-error" role="alert" className="text-sm text-destructive">
                  {cycleError}
                </p>
              )}
            </fieldset>
          )}
          {!cycleChanged && card?.hasPastCycles && (
            <div className="grid gap-2 rounded-lg border p-3 sm:col-span-2">
              <div className="flex items-start gap-2">
                <Checkbox
                  id="cycle-fix-past"
                  className="mt-0.5"
                  checked={cycleChange === 'correction'}
                  onCheckedChange={(checked) =>
                    setCycleChange(checked === true ? 'correction' : null)
                  }
                  aria-describedby="cycle-fix-past-hint"
                />
                <Label htmlFor="cycle-fix-past" className="font-normal">
                  Estes dias sempre valeram: recalcular as compras antigas.
                </Label>
              </div>
              <p id="cycle-fix-past-hint" className="text-xs text-muted-foreground">
                {cycleChange === 'correction'
                  ? correctionHint
                  : 'O fechamento ou vencimento deste cartão já mudou, e as compras antigas seguem os dias anteriores.'}
              </p>
            </div>
          )}

          <FormField
            label="Conta para pagar a fatura"
            error={errors.defaultAccountId?.message}
            description="Opcional: já vem escolhida ao pagar a fatura."
            className="sm:col-span-2"
          >
            {(control) => (
              <Controller
                control={form.control}
                name="defaultAccountId"
                render={({ field }) => (
                  <AccountSelect
                    {...control}
                    noneLabel="Nenhuma"
                    value={field.value ?? null}
                    onChange={(value) => field.onChange(value || null)}
                  />
                )}
              />
            )}
          </FormField>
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
          <Button type="submit" form="card-form" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : card ? 'Salvar' : 'Cadastrar cartão'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
