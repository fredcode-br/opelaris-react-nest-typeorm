import { describe, expect, it } from 'vitest';
import {
  accountCreateSchema,
  cardCreateSchema,
  cardUpdateSchema,
  invoicePaymentCreateSchema,
  purchaseAnticipateSchema,
  purchaseCreateSchema,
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

  it('parcelamento: parcela atual até o total, e total de pelo menos um centavo por parcela', () => {
    const parse = (amountCents: number, current: number, count: number, amountIs: string) =>
      transactionCreateSchema.safeParse({
        type: 'expense',
        description: 'Sofá',
        categoryId: ACCOUNT,
        accountId: ACCOUNT,
        date: '2027-01-10',
        dueDate: '2027-01-10',
        amountCents,
        installment: { current, count, amountIs },
      });
    expect(parse(10_000, 3, 6, 'installment').success).toBe(true);
    expect(parse(1, 1, 6, 'installment').success).toBe(true);
    expect(parse(5, 1, 6, 'total').error?.issues[0]?.path).toEqual(['amountCents']);
    expect(parse(10_000, 7, 6, 'total').error?.issues[0]?.path).toEqual(['installment', 'current']);
    expect(parse(10_000, 1, 1, 'total').success).toBe(false);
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

describe('cartões e compras (Etapa 6)', () => {
  const card = {
    name: ' Nubank ',
    brand: 'mastercard',
    limitCents: 500_000,
    closingDay: 31,
    dueDay: 7,
    color: 'violet',
    icon: 'credit-card',
  };

  it('cartão: dias de 1 a 31, sem campos de número/CVV (RF071)', () => {
    const parsed = cardCreateSchema.parse({ ...card, number: '4111111111111111', cvv: '123' });
    expect(parsed.name).toBe('Nubank');
    expect(parsed).not.toHaveProperty('number');
    expect(parsed).not.toHaveProperty('cvv');
    expect(cardCreateSchema.safeParse({ ...card, closingDay: 32 }).success).toBe(false);
    expect(cardCreateSchema.safeParse({ ...card, dueDay: 0 }).success).toBe(false);
    expect(cardCreateSchema.safeParse({ ...card, limitCents: 0 }).success).toBe(false);
  });

  it('cartão: mudança de ciclo é "current", "next" ou ausente', () => {
    expect(cardUpdateSchema.parse({ ...card, version: 1 }).cycleChange).toBeNull();
    expect(cardUpdateSchema.safeParse({ ...card, version: 1, cycleChange: 'later' }).success).toBe(
      false,
    );
  });

  const purchase = {
    cardId: '11111111-1111-4111-8111-111111111111',
    description: 'Geladeira',
    totalCents: 300_000,
    date: '2026-12-14',
    installments: 10,
    categoryId: '22222222-2222-4222-8222-222222222222',
  };

  it('compra: padrões, 1 a 48 parcelas e pagas fora ≤ parcelas', () => {
    const parsed = purchaseCreateSchema.parse(purchase);
    expect(parsed).toMatchObject({ paidOutsideCount: 0, confirmOverLimit: false, notes: null });
    expect(purchaseCreateSchema.safeParse({ ...purchase, installments: 49 }).success).toBe(false);
    expect(purchaseCreateSchema.safeParse({ ...purchase, installments: 0 }).success).toBe(false);
    const tooMany = purchaseCreateSchema.safeParse({ ...purchase, paidOutsideCount: 11 });
    expect(tooMany.success).toBe(false);
    expect(tooMany.error?.issues[0]?.path).toEqual(['paidOutsideCount']);
  });

  it('compra: total precisa de ao menos 1 centavo por parcela', () => {
    const result = purchaseCreateSchema.safeParse({ ...purchase, totalCents: 5, installments: 6 });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['installments']);
  });

  it('pagamento de fatura e antecipação', () => {
    expect(
      invoicePaymentCreateSchema.safeParse({
        accountId: purchase.cardId,
        amountCents: 0,
        paidOn: '2026-12-14',
      }).success,
    ).toBe(false);
    expect(purchaseAnticipateSchema.parse({ count: 2 }).discountCents).toBe(0);
    expect(purchaseAnticipateSchema.safeParse({ count: 0 }).success).toBe(false);
  });
});
