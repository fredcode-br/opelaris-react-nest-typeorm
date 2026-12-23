import { describe, expect, it } from 'vitest';
import {
  categoryAnalysisQuerySchema,
  dashboardQuerySchema,
  forecastQuerySchema,
  upcomingQuerySchema,
} from '../index.js';

const ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';

describe('dashboard schemas', () => {
  it('filtros: padrão "all"; conta e cartão juntos são recusados', () => {
    expect(dashboardQuerySchema.parse({ month: '2026-12' })).toMatchObject({ status: 'all' });
    expect(
      dashboardQuerySchema.safeParse({ month: '2026-12', accountId: ID, cardId: ID }).success,
    ).toBe(false);
    expect(
      categoryAnalysisQuerySchema.safeParse({ month: '2026-12', accountId: ID, cardId: ID })
        .success,
    ).toBe(false);
  });

  it('previsão: horizontes 30, 90, 180 e 365 (L-12); padrão 30', () => {
    expect(forecastQuerySchema.parse({}).horizon).toBe(30);
    expect(forecastQuerySchema.parse({ horizon: '180' }).horizon).toBe(180);
    expect(forecastQuerySchema.safeParse({ horizon: '60' }).success).toBe(false);
  });

  it('vencimentos: padrão 7 dias, no máximo 30 (Q-24)', () => {
    expect(upcomingQuerySchema.parse({}).days).toBe(7);
    expect(upcomingQuerySchema.safeParse({ days: '31' }).success).toBe(false);
  });
});
