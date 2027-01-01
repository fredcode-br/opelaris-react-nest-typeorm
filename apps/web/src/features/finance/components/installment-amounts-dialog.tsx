import { formatBRL, type PurchaseDetail, type PurchaseInstallment } from '@opelaris/shared';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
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
import { FormAlert } from '@/features/auth/components/auth-card';
import { ApiError } from '@/lib/http';
import { useAdjustInstallments } from '../api/finance-api';
import { INSTALLMENT_STATUS_LABELS, invoiceLabel } from '../lib/finance-format';

const where = (item: PurchaseInstallment) =>
  item.dueDate ? `Fatura ${invoiceLabel(item.dueDate)}` : INSTALLMENT_STATUS_LABELS[item.status];

/** Valor de cada parcela, para bater com o banco nos centavos (Q-37). O total não muda. */
export function InstallmentAmountsDialog({
  purchase,
  onClose,
}: {
  purchase: PurchaseDetail;
  onClose: () => void;
}) {
  const adjust = useAdjustInstallments();
  const { installments, totalCents } = purchase;
  const [amounts, setAmounts] = useState(() => installments.map((item) => item.amountCents));
  // Versão de quando a tela abriu: se a compra mudar em outro lugar, a API recusa.
  const [version] = useState(purchase.version);
  const [formError, setFormError] = useState<string | null>(null);

  const missing = totalCents - amounts.reduce((sum, cents) => sum + cents, 0);
  const hasZero = amounts.some((cents) => cents <= 0);
  const unchanged = installments.every((item, index) => item.amountCents === amounts[index]);
  const last = installments.findLastIndex((item) => item.adjustable);
  const canFillLast = missing !== 0 && (amounts[last] ?? 0) + missing > 0;

  const change = (index: number, cents: number) => {
    setFormError(null);
    setAmounts((current) => current.map((value, i) => (i === index ? cents : value)));
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (missing !== 0 || hasZero) {
      setFormError(
        missing !== 0
          ? `A soma das parcelas precisa ser igual ao total da compra (${formatBRL(totalCents)}).`
          : 'Cada parcela precisa ter pelo menos R$ 0,01.',
      );
      return;
    }
    if (unchanged) {
      onClose();
      return;
    }
    try {
      await adjust.mutateAsync({ purchaseId: purchase.id, amounts, version });
      toast.success('Valores das parcelas ajustados.');
      onClose();
    } catch (error) {
      setFormError(
        error instanceof ApiError ? error.message : 'Não foi possível concluir. Tente novamente.',
      );
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ajustar valor das parcelas</DialogTitle>
          <DialogDescription>
            Deixe cada parcela com o valor cobrado pelo banco. O total da compra continua{' '}
            {formatBRL(totalCents)}.
          </DialogDescription>
        </DialogHeader>
        <form
          id="installment-amounts-form"
          onSubmit={(event) => void onSubmit(event)}
          noValidate
          className="grid gap-4"
        >
          <FormAlert message={formError} />
          <ul className="-mx-1 grid max-h-[45dvh] gap-2 overflow-y-auto p-1">
            {installments.map((item, index) => {
              const inputId = `installment-amount-${item.number}`;
              return (
                <li key={item.id} className="flex items-center gap-3">
                  <label htmlFor={inputId} className="min-w-0 flex-1 text-sm">
                    <span className="font-medium">Parcela {item.number}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {where(item)}
                      {!item.adjustable && ' · fechada ou com pagamento'}
                    </span>
                  </label>
                  <MoneyInput
                    id={inputId}
                    className="w-36 shrink-0"
                    disabled={!item.adjustable}
                    value={amounts[index] || null}
                    onValueChange={(cents) => change(index, cents ?? 0)}
                  />
                </li>
              );
            })}
          </ul>
          <div
            className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-lg bg-muted px-3 py-2 text-sm"
            aria-live="polite"
          >
            {missing === 0 ? (
              <p>A soma bate com o total da compra.</p>
            ) : (
              <p>
                {missing > 0 ? 'Falta distribuir ' : 'Passou do total em '}
                <MoneyValue cents={Math.abs(missing)} className="font-semibold" />
              </p>
            )}
            {canFillLast && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => change(last, (amounts[last] ?? 0) + missing)}
              >
                Acertar na parcela {installments[last]?.number}
              </Button>
            )}
          </div>
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="installment-amounts-form" disabled={adjust.isPending}>
            {adjust.isPending ? 'Salvando…' : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
