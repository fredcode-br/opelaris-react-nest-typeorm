import { describe, expect, it } from 'vitest';
import {
  accountCreateSchema,
  adjustmentCreateSchema,
  transactionCreateSchema,
  transactionListQuerySchema,
  transferCreateSchema,
} from './finance.js';

const ACCOUNT = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';

describe('esquemas financeiros', () => {
  it('conta aceita saldo inicial negativo e normaliza textos opcionais', () => {
    const data = accountCreateSchema.parse({
      name: '  Conta   Corrente ',
      type: 'checking',
      institution: '  ',
      initialBalanceCents: -1500,
      initialBalanceDate: '2026-01-01',
      color: 'blue',
      icon: 'landmark',
    });
    expect(data).toMatchObject({
      name: 'Conta Corrente',
      institution: null,
      initialBalanceCents: -1500,
    });
  });

  it('ajuste de valor zero é rejeitado', () => {
    const result = adjustmentCreateSchema.safeParse({
      amountCents: 0,
      date: '2026-01-01',
      reason: 'x',
    });
    expect(result.success).toBe(false);
  });

  it('lançamento exige valor positivo em centavos', () => {
    const base = {
      type: 'expense',
      description: 'Mercado',
      categoryId: ACCOUNT,
      accountId: ACCOUNT,
      date: '2026-01-01',
      dueDate: '2026-01-01',
    };
    expect(transactionCreateSchema.safeParse({ ...base, amountCents: 0 }).success).toBe(false);
    expect(transactionCreateSchema.safeParse({ ...base, amountCents: 10.5 }).success).toBe(false);
    expect(transactionCreateSchema.parse({ ...base, amountCents: 1050 }).settledOn).toBeNull();
  });

  it('transferência exige contas distintas', () => {
    const base = { fromAccountId: ACCOUNT, amountCents: 100, date: '2026-01-01' };
    const same = transferCreateSchema.safeParse({ ...base, toAccountId: ACCOUNT });
    expect(same.success).toBe(false);
    expect(same.error?.issues[0]?.path).toEqual(['toAccountId']);
    expect(transferCreateSchema.safeParse({ ...base, toAccountId: OTHER }).success).toBe(true);
  });

  it('filtros validam período e faixa de valores', () => {
    expect(
      transactionListQuerySchema.safeParse({ from: '2026-02-01', to: '2026-01-01' }).success,
    ).toBe(false);
    expect(transactionListQuerySchema.safeParse({ minCents: '500', maxCents: '100' }).success).toBe(
      false,
    );
    expect(transactionListQuerySchema.parse({ minCents: '100' })).toMatchObject({
      minCents: 100,
      page: 1,
      sort: 'date',
      order: 'desc',
    });
  });
});
