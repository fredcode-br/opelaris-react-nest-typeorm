import { type Cents, formatBRL, parseBRL } from '@opelaris/shared';
import { type ClipboardEvent, type ComponentProps, type KeyboardEvent } from 'react';
import { cn } from '@/lib/cn';

/** Até R$ 9.999.999.999,99 (12 dígitos): suficiente para finanças pessoais. */
const MAX_DIGITS = 12;

type NativeInputProps = Omit<
  ComponentProps<'input'>,
  'value' | 'onChange' | 'type' | 'defaultValue'
>;

interface MoneyInputProps extends NativeInputProps {
  value: Cents | null;
  onValueChange: (cents: Cents | null) => void;
}

function digitsToCents(digits: string): Cents | null {
  const trimmed = digits.replace(/^0+/, '').slice(0, MAX_DIGITS);
  return trimmed === '' ? null : Number(trimmed);
}

/**
 * Campo de valor no estilo "calculadora" dos apps financeiros brasileiros:
 * cada dígito entra pela direita (1 → R$ 0,01; 1234 → R$ 12,34).
 * Com texto selecionado, digitar substitui a seleção e Backspace a apaga.
 * Abre o teclado numérico no celular e nunca usa ponto flutuante.
 */
export function MoneyInput({
  value,
  onValueChange,
  className,
  onKeyDown,
  ...props
}: MoneyInputProps) {
  const display = value === null ? '' : formatBRL(value);

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;

    // Dígitos fora da seleção: sem seleção, é o valor inteiro (o cursor não importa).
    const { selectionStart, selectionEnd } = event.currentTarget;
    const start = selectionStart ?? 0;
    const end = selectionEnd ?? start;
    const selected = end > start;
    const current = selected
      ? (display.slice(0, start) + display.slice(end)).replace(/\D/g, '')
      : value === null
        ? ''
        : String(value);
    if (/^\d$/.test(event.key)) {
      event.preventDefault();
      onValueChange(digitsToCents(current + event.key));
    } else if (event.key === 'Backspace') {
      event.preventDefault();
      onValueChange(digitsToCents(selected ? current : current.slice(0, -1)));
    } else if (event.key === 'Delete') {
      event.preventDefault();
      onValueChange(null);
    }
  };

  // Teclados virtuais do Android nem sempre disparam keydown com a tecla: usa o texto final.
  const handleChange = (text: string) => {
    onValueChange(digitsToCents(text.replace(/\D/g, '')));
  };

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    const parsed = parseBRL(event.clipboardData.getData('text'));
    if (parsed !== null && parsed >= 0) onValueChange(digitsToCents(String(parsed)));
  };

  return (
    <input
      {...props}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder={props.placeholder ?? 'R$ 0,00'}
      value={display}
      onKeyDown={handleKeyDown}
      onChange={(event) => handleChange(event.target.value)}
      onPaste={handlePaste}
      data-money
      className={cn(
        'h-10 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-xs tabular-nums transition-[color,box-shadow] outline-none pointer-coarse:h-11 placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30',
        'focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/70',
        'aria-invalid:border-destructive aria-invalid:ring-destructive/20',
        className,
      )}
    />
  );
}
