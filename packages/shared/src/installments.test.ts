import { describe, expect, it } from 'vitest';
import { installmentDate, planInstallments } from './installments.js';

describe('parcelamento em conta (Q-35)', () => {
  it('lança da parcela atual até a última, com o valor de cada parcela', () => {
    expect(planInstallments(10_000, { current: 3, count: 6, amountIs: 'installment' })).toEqual([
      { number: 3, amountCents: 10_000, offset: 0 },
      { number: 4, amountCents: 10_000, offset: 1 },
      { number: 5, amountCents: 10_000, offset: 2 },
      { number: 6, amountCents: 10_000, offset: 3 },
    ]);
  });

  it('divide o total por todas as parcelas, inclusive as já quitadas', () => {
    const all = planInstallments(10_000, { current: 1, count: 3, amountIs: 'total' });
    expect(all.map((item) => item.amountCents)).toEqual([3334, 3333, 3333]);
    const rest = planInstallments(10_000, { current: 2, count: 3, amountIs: 'total' });
    expect(rest.map((item) => item.amountCents)).toEqual([3333, 3333]);
  });

  it('mantém o dia do vencimento, mesmo depois de um mês mais curto', () => {
    expect([0, 1, 2].map((offset) => installmentDate('2026-12-31', offset))).toEqual([
      '2026-12-31',
      '2027-01-31',
      '2027-02-28',
    ]);
    expect(installmentDate('2026-12-31', 3)).toBe('2027-03-31');
  });
});
