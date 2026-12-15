import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BudgetProgress } from './budget-progress';

describe('BudgetProgress', () => {
  it('apresenta limite de despesa com a situação vinda da API e o valor disponível', () => {
    render(
      <BudgetProgress
        kind="expense_limit"
        status="within"
        label="Alimentação"
        plannedCents={150000}
        actualCents={82000}
        expectedCents={20000}
        balanceCents={48000}
      />,
    );
    const bar = screen.getByRole('progressbar', { name: /Alimentação: 55% do limite usado/ });
    expect(bar).toHaveAttribute('aria-valuenow', '55');
    expect(screen.getByText('Dentro do limite · 55%')).toBeInTheDocument();
    expect(screen.getByText(/Comprometido: R\$ 200,00/)).toBeInTheDocument();
    expect(screen.getByText(/Disponível: R\$ 480,00/)).toBeInTheDocument();
  });

  it('limita a barra a 100% e informa o excesso', () => {
    render(
      <BudgetProgress
        kind="expense_limit"
        status="exceeded"
        label="Transporte"
        plannedCents={40000}
        actualCents={46500}
        balanceCents={-6500}
      />,
    );
    const bar = screen.getByRole('progressbar');
    expect(bar).toHaveAttribute('aria-valuenow', '100');
    expect(bar).toHaveAttribute('aria-valuetext', '116%');
    expect(screen.getByText('Limite excedido · 116%')).toBeInTheDocument();
    expect(screen.getByText(/Excedido em R\$ 65,00/)).toBeInTheDocument();
  });

  it('apresenta meta de receita com o quanto falta', () => {
    render(
      <BudgetProgress
        kind="income_goal"
        status="in_progress"
        label="Freelas"
        plannedCents={300000}
        actualCents={180000}
        balanceCents={120000}
      />,
    );
    expect(screen.getByRole('progressbar', { name: /da meta recebido/ })).toBeInTheDocument();
    expect(screen.getByText(/Faltam R\$ 1.200,00/)).toBeInTheDocument();
  });

  it('não divide por zero quando o planejado é zero', () => {
    render(
      <BudgetProgress
        kind="income_goal"
        status="achieved"
        label="Outros"
        plannedCents={0}
        actualCents={5000}
        balanceCents={-5000}
      />,
    );
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
    expect(screen.getByText(/Superou em R\$ 50,00/)).toBeInTheDocument();
  });

  it('usa o percentual calculado pela API (sem arredondar 79,98% para 80%)', () => {
    render(
      <BudgetProgress
        kind="expense_limit"
        status="within"
        label="Lazer"
        percent={79}
        plannedCents={50000}
        actualCents={39990}
        balanceCents={10010}
      />,
    );
    expect(screen.getByText('Dentro do limite · 79%')).toBeInTheDocument();
  });
});
