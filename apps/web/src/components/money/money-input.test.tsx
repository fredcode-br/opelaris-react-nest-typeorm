import type { Cents } from '@opelaris/shared';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { MoneyInput } from './money-input';

function Harness({ onChange }: { onChange?: (value: Cents | null) => void }) {
  const [value, setValue] = useState<Cents | null>(null);
  return (
    <MoneyInput
      aria-label="Valor"
      value={value}
      onValueChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
}

describe('MoneyInput', () => {
  it('digita no estilo calculadora: os dígitos entram pela direita, em centavos', async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const input = screen.getByRole('textbox', { name: 'Valor' });

    await userEvent.type(input, '123456');
    expect(input).toHaveValue('R$ 1.234,56');
    expect(onChange).toHaveBeenLastCalledWith(123456);
  });

  it('apaga o último dígito com Backspace e limpa com Delete', async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const input = screen.getByRole('textbox', { name: 'Valor' });

    await userEvent.type(input, '1050{Backspace}');
    expect(onChange).toHaveBeenLastCalledWith(105);
    expect(input).toHaveValue('R$ 1,05');

    await userEvent.type(input, '{Delete}');
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(input).toHaveValue('');
  });

  it('com o valor selecionado, digitar substitui e Backspace apaga', async () => {
    render(<Harness />);
    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Valor' });

    await userEvent.type(input, '360000');
    input.select();
    await userEvent.keyboard('4');
    expect(input).toHaveValue('R$ 0,04');

    input.select();
    await userEvent.keyboard('{Backspace}');
    expect(input).toHaveValue('');
  });

  it('aceita colar um valor em reais no formato brasileiro', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const input = screen.getByRole('textbox', { name: 'Valor' });

    fireEvent.paste(input, { clipboardData: { getData: () => '1.250,90' } });
    expect(onChange).toHaveBeenLastCalledWith(125090);
  });

  it('ignora texto colado que não é um valor válido', () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    fireEvent.paste(screen.getByRole('textbox', { name: 'Valor' }), {
      clipboardData: { getData: () => 'abc' },
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('abre o teclado numérico no celular', () => {
    render(<Harness />);
    expect(screen.getByRole('textbox', { name: 'Valor' })).toHaveAttribute('inputmode', 'numeric');
  });
});
