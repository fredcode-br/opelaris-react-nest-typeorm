import { describe, expect, it } from 'vitest';
import { yearMonthKey, monthBounds, parseYearMonth } from '../dates.js';
import {
  budgetCreateSchema,
  budgetRepeatSchema,
  categoryAnalysisQuerySchema,
  yearMonthSchema,
} from './planning.js';

const uuid = '0b9f4a52-1c2d-4e5f-8a9b-0c1d2e3f4a5b';

describe('meses "AAAA-MM"', () => {
  it('converte nos dois sentidos e calcula o primeiro e o último dia', () => {
    expect(yearMonthKey({ year: 2027, month: 2 })).toBe('2027-02');
    expect(parseYearMonth('2027-02')).toEqual({ year: 2027, month: 2 });
    expect(parseYearMonth('2027-13')).toBeNull();
    expect(monthBounds('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });

  it('valida o mês nos esquemas', () => {
    expect(yearMonthSchema.safeParse('2026-12').success).toBe(true);
    expect(yearMonthSchema.safeParse('2026-1').success).toBe(false);
  });
});

describe('limites e metas (Etapa 7)', () => {
  it('exige valor positivo (RN032) e normaliza a descrição vazia', () => {
    expect(
      budgetCreateSchema.safeParse({ categoryId: uuid, month: '2026-12', amountCents: 0 }).success,
    ).toBe(false);
    const parsed = budgetCreateSchema.parse({
      categoryId: uuid,
      month: '2026-12',
      amountCents: 50000,
      description: '  ',
    });
    expect(parsed.description).toBeNull();
  });

  it('repete por 1 a 12 meses (Q-21)', () => {
    expect(budgetRepeatSchema.safeParse({ months: 12 }).success).toBe(true);
    expect(budgetRepeatSchema.safeParse({ months: 13 }).success).toBe(false);
    expect(budgetRepeatSchema.safeParse({ months: 0 }).success).toBe(false);
  });

  it('análise por categoria assume despesas quando o tipo não vem', () => {
    expect(categoryAnalysisQuerySchema.parse({ month: '2026-12' }).type).toBe('expense');
  });
});
