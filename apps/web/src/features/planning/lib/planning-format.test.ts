import type { ExpenseLimit } from '@opelaris/shared';
import { renderHook } from '@testing-library/react';
import { toast } from 'sonner';
import { describe, expect, it, vi } from 'vitest';
import { alertingLimits, alertMessage, categorySlices, variationText } from './planning-format';
import { useBudgetAlertWatcher } from './use-budget-alert-watcher';

vi.mock('sonner', () => ({ toast: { warning: vi.fn(), error: vi.fn() } }));

const limit = (overrides: Partial<ExpenseLimit> = {}): ExpenseLimit => ({
  id: 'b1',
  kind: 'expense_limit',
  category: {
    id: 'c1',
    name: 'Alimentação',
    type: 'expense',
    color: 'orange',
    icon: 'utensils',
    parentName: null,
    archived: false,
  },
  month: '2026-12',
  amountCents: 50_000,
  description: null,
  includesSubcategories: true,
  coveredByParent: false,
  percent: 50,
  version: 1,
  usedCents: 25_000,
  committedCents: 0,
  remainingCents: 25_000,
  status: 'within',
  ...overrides,
});

describe('planning-format', () => {
  it('variação: valor e percentual em relação ao período comparado', () => {
    expect(variationText(15_000, 10_000)).toMatch(/^R\$\s50,00 a mais \(\+50%\)$/);
    expect(variationText(5_000, 10_000)).toMatch(/R\$\s50,00 a menos \(−50%\)/);
    expect(variationText(10_000, 10_000)).toBe('Igual ao período comparado');
    expect(variationText(10_000, null)).toBeNull();
    expect(variationText(10_000, 0)).toMatch(/R\$\s100,00 a mais$/);
  });

  it('fatias: no máximo 8 cores, excedente em "Outras", cor pela ordem do cadastro', () => {
    const items = Array.from({ length: 10 }, (_, index) => ({
      id: `c${index}`,
      label: `Categoria ${index}`,
      valueCents: (index + 1) * 1_000,
    }));
    const order = items.map((item) => item.id);
    const slices = categorySlices(items, order);
    expect(slices).toHaveLength(8);
    expect(slices.at(-1)).toMatchObject({ id: '__other__', label: 'Outras (3)', colorSlot: 0 });
    expect(slices.at(-1)?.valueCents).toBe(6_000);
    expect(slices.at(-1)?.grouped?.map((slice) => slice.id)).toEqual(['c2', 'c1', 'c0']);
    // Mantidas c3..c9; a de menor posição no cadastro (c3) recebe a 1ª cor.
    expect(slices.find((slice) => slice.id === 'c3')?.colorSlot).toBe(1);
    expect(slices.find((slice) => slice.id === 'c9')?.colorSlot).toBe(7);
    expect(new Set(slices.map((slice) => slice.colorSlot)).size).toBe(8);
    expect(categorySlices([{ id: 'x', label: 'X', valueCents: 0 }], ['x'])).toEqual([]);
  });

  it('avisos: só limites a partir de 80% (Q-19), com mensagem clara', () => {
    const items = [
      limit(),
      limit({ id: 'b2', status: 'warning', percent: 84 }),
      limit({ id: 'b3', status: 'exceeded', usedCents: 55_000, percent: 110 }),
    ];
    expect(alertingLimits(items).map((item) => item.id)).toEqual(['b2', 'b3']);
    expect(alertMessage(items[1] as ExpenseLimit)).toBe('Alimentação: você já usou 84% do limite.');
    expect(alertMessage(items[2] as ExpenseLimit)).toMatch(/limite excedido em R\$\s50,00\.$/);
  });

  it('observador: avisa só quando a faixa sobe, nunca no carregamento inicial', () => {
    const { rerender } = renderHook(({ limits }) => useBudgetAlertWatcher(limits), {
      initialProps: { limits: [limit({ status: 'warning', percent: 85 })] as ExpenseLimit[] },
    });
    expect(toast.warning).not.toHaveBeenCalled();

    rerender({ limits: [limit({ status: 'warning', percent: 90 })] });
    expect(toast.warning).not.toHaveBeenCalled();

    rerender({ limits: [limit({ status: 'reached', percent: 100, usedCents: 50_000 })] });
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringMatching(/Alimentação: limite atingido/),
      expect.objectContaining({ description: expect.stringContaining('nenhuma despesa') }),
    );

    rerender({ limits: [limit({ status: 'within', percent: 10 })] });
    rerender({ limits: [limit({ status: 'warning', percent: 80 })] });
    expect(toast.warning).toHaveBeenCalledTimes(1);
  });
});
