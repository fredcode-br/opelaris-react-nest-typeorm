import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';

const TEXTS = {
  card: { label: 'Compra recorrente', hint: 'Assinatura ou cobrança que se repete no cartão.' },
  expense: {
    label: 'Despesa recorrente',
    hint: 'Aluguel, internet, escola e outras que se repetem.',
  },
  income: {
    label: 'Receita recorrente',
    hint: 'Salário, aluguel recebido e outras que se repetem.',
  },
};

export type RepeatKind = keyof typeof TEXTS;

/** Alterna entre lançamento único e recorrente, levando o que já foi digitado. */
export function RepeatSwitch({
  kind,
  checked,
  autoFocus,
  onChange,
}: {
  kind: RepeatKind;
  checked: boolean;
  autoFocus?: boolean;
  onChange: () => void;
}) {
  const { label, hint } = TEXTS[kind];
  return (
    <div className="flex items-center gap-3 rounded-lg border px-3 py-2 sm:col-span-2">
      <Switch
        id="repeat-switch"
        checked={checked}
        onCheckedChange={onChange}
        autoFocus={autoFocus}
        aria-describedby="repeat-switch-hint"
      />
      <div>
        <Label htmlFor="repeat-switch">{label}</Label>
        <p id="repeat-switch-hint" className="text-xs text-muted-foreground">
          {hint}
        </p>
      </div>
    </div>
  );
}
