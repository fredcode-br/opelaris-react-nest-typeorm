import { describe, expect, it } from 'vitest';
import { compareText, donutValues, dueText, samplePoints, urgentItems } from './dashboard-format';

describe('dashboard-format', () => {
  it('dueText: atrasado, hoje, amanhã e em N dias', () => {
    expect(dueText('2026-12-12', '2026-12-14')).toBe('Atrasado há 2 dias');
    expect(dueText('2026-12-13', '2026-12-14')).toBe('Atrasado há 1 dia');
    expect(dueText('2026-12-14', '2026-12-14')).toBe('Vence hoje');
    expect(dueText('2026-12-15', '2026-12-14')).toBe('Vence amanhã');
    expect(dueText('2027-01-01', '2026-12-14')).toBe('Vence em 18 dias');
  });

  it('urgentItems: só atrasados, hoje e amanhã (Q-24)', () => {
    const item = (dueDate: string, overdue = false) =>
      ({ id: dueDate, dueDate, overdue }) as Parameters<typeof urgentItems>[0][number];
    const result = urgentItems(
      [item('2026-12-10', true), item('2026-12-14'), item('2026-12-15'), item('2026-12-16')],
      '2026-12-14',
    );
    expect(result.map((entry) => entry.id)).toEqual(['2026-12-10', '2026-12-14', '2026-12-15']);
  });

  it('samplePoints mantém primeiro, último e o ponto mais baixo', () => {
    const points = Array.from({ length: 366 }, (_, index) => ({
      date: `d${String(index).padStart(3, '0')}`,
      balanceCents: index === 123 ? -500 : 1000 + index,
    }));
    const sampled = samplePoints(points, 30);
    expect(sampled.length).toBeLessThanOrEqual(31);
    expect(sampled[0]?.date).toBe('d000');
    expect(sampled.at(-1)?.date).toBe('d365');
    expect(sampled.some((point) => point.balanceCents === -500)).toBe(true);
  });

  it('compareText', () => {
    expect(compareText(110, 100, 'novembro')).toBe('+10% vs. novembro');
    expect(compareText(90, 100, 'novembro')).toBe('-10% vs. novembro');
    expect(compareText(0, 0, 'novembro')).toBe('Igual a novembro');
    expect(compareText(5, 0, 'novembro')).toBe('Sem valor em novembro');
    expect(compareText(5, null, 'novembro')).toBeNull();
  });

  it('donutValues: por categoria, por subcategoria (mesmo total) e com filtro (RF053)', () => {
    const items = [
      {
        category: { id: 'food', name: 'Alimentação' },
        realizedCents: 300,
        forecastCents: 50,
        directRealizedCents: 100,
        directForecastCents: 0,
        children: [
          {
            category: { id: 'market', name: 'Supermercado' },
            realizedCents: 200,
            forecastCents: 50,
          },
        ],
      },
    ] as unknown as Parameters<typeof donutValues>[0];
    const base = { forecast: false, bySubcategory: false, categoryId: null };
    expect(donutValues(items, base)).toEqual([
      { id: 'food', label: 'Alimentação', valueCents: 300 },
    ]);
    expect(donutValues(items, { ...base, bySubcategory: true })).toEqual([
      { id: 'food', label: 'Alimentação (geral)', valueCents: 100 },
      { id: 'market', label: 'Supermercado', valueCents: 200 },
    ]);
    expect(donutValues(items, { ...base, categoryId: 'market' })).toEqual([
      { id: 'market', label: 'Supermercado', valueCents: 200 },
    ]);
    expect(donutValues(items, { ...base, categoryId: 'other' })).toEqual([]);
  });
});
