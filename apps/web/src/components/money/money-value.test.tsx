import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MoneyValue } from './money-value';

describe('MoneyValue', () => {
  it('exibe valor neutro sem sinal extra', () => {
    render(<MoneyValue cents={123456} />);
    expect(screen.getByText('R$ 1.234,56')).toBeInTheDocument();
  });

  it('marca receitas com "+" e despesas com "-" (cor não é o único indicador)', () => {
    render(
      <>
        <MoneyValue cents={5000} tone="income" />
        <MoneyValue cents={5000} tone="expense" />
      </>,
    );
    expect(screen.getByText('+R$ 50,00')).toHaveClass('text-income');
    expect(screen.getByText('-R$ 50,00')).toHaveClass('text-expense');
  });

  it('no modo automático, o sinal do valor define o tom', () => {
    render(
      <>
        <MoneyValue cents={-1999} tone="auto" />
        <MoneyValue cents={1999} tone="auto" />
      </>,
    );
    expect(screen.getByText('-R$ 19,99')).toHaveClass('text-expense');
    expect(screen.getByText('+R$ 19,99')).toHaveClass('text-income');
  });
});
