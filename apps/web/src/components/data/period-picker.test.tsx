import type { YearMonth } from '@opelaris/shared';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { formatYearMonth } from '@/lib/format-period';
import { PeriodPicker } from './period-picker';

function Harness({ initial }: { initial: YearMonth }) {
  const [value, setValue] = useState(initial);
  return <PeriodPicker value={value} onChange={setValue} />;
}

describe('formatYearMonth', () => {
  it('formata em pt-BR com inicial maiúscula', () => {
    expect(formatYearMonth({ year: 2026, month: 12 })).toBe('Dezembro de 2026');
    expect(formatYearMonth({ year: 2027, month: 3 })).toBe('Março de 2027');
  });
});

describe('PeriodPicker', () => {
  it('navega pelos meses atravessando a virada do ano', async () => {
    render(<Harness initial={{ year: 2026, month: 12 }} />);
    await userEvent.click(screen.getByRole('button', { name: 'Próximo mês' }));
    expect(screen.getByRole('button', { name: /Janeiro de 2027/ })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Mês anterior' }));
    await userEvent.click(screen.getByRole('button', { name: 'Mês anterior' }));
    expect(screen.getByRole('button', { name: /Novembro de 2026/ })).toBeInTheDocument();
  });

  it('permite saltar para um mês de outro ano pela grade', async () => {
    render(<Harness initial={{ year: 2026, month: 12 }} />);
    await userEvent.click(screen.getByRole('button', { name: /Alterar mês/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Ano anterior' }));
    await userEvent.click(screen.getByRole('button', { name: 'Março de 2025' }));

    expect(screen.getByRole('button', { name: /Período: Março de 2025/ })).toBeInTheDocument();
  });
});
