import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';

/** Alterna entre compra única/parcelada e compra recorrente, levando o que já foi digitado. */
export function RepeatSwitch({
  checked,
  autoFocus,
  onChange,
}: {
  checked: boolean;
  autoFocus?: boolean;
  onChange: () => void;
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border px-3 py-2 sm:col-span-2">
      <Switch
        id="purchase-repeat"
        checked={checked}
        onCheckedChange={onChange}
        autoFocus={autoFocus}
        aria-describedby="purchase-repeat-hint"
      />
      <div>
        <Label htmlFor="purchase-repeat">Compra recorrente</Label>
        <p id="purchase-repeat-hint" className="text-xs text-muted-foreground">
          Assinatura ou cobrança que se repete no cartão.
        </p>
      </div>
    </div>
  );
}
