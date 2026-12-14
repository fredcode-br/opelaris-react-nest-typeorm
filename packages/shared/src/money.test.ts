import { describe, expect, it } from 'vitest';
import { formatBRL, parseBRL, splitInstallments, sumCents } from './money.js';

const normalizeSpaces = (text: string) => text.replace(/\u00A0/g, ' ');

describe('formatBRL', () => {
  it('formata centavos em reais no padrão pt-BR', () => {
    expect(normalizeSpaces(formatBRL(123456))).toBe('R$ 1.234,56');
    expect(normalizeSpaces(formatBRL(5))).toBe('R$ 0,05');
    expect(normalizeSpaces(formatBRL(0))).toBe('R$ 0,00');
  });

  it('formata valores negativos', () => {
    expect(normalizeSpaces(formatBRL(-1050))).toBe('-R$ 10,50');
  });

  it('rejeita valores que não são centavos inteiros', () => {
    expect(() => formatBRL(10.5)).toThrow(RangeError);
  });
});

describe('parseBRL', () => {
  it.each([
    ['1.234,56', 123456],
    ['1234,56', 123456],
    ['1234,5', 123450],
    ['R$ 10', 1000],
    ['0,05', 5],
    ['-3,20', -320],
    ['1.000.000', 100000000],
  ])('converte "%s" em %i centavos', (input, expected) => {
    expect(parseBRL(input)).toBe(expected);
  });

  it('evita o erro clássico de ponto flutuante (0,1 + 0,2)', () => {
    const a = parseBRL('0,10');
    const b = parseBRL('0,20');
    expect(a !== null && b !== null && a + b).toBe(30);
  });

  it.each(['', 'abc', '1,234', '12,345', '1.23,45', '--1', '1.2345'])(
    'retorna null para entrada inválida "%s"',
    (input) => {
      expect(parseBRL(input)).toBeNull();
    },
  );
});

describe('splitInstallments', () => {
  it('distribui R$ 100 em 3 parcelas somando exatamente R$ 100 (US009/CT012)', () => {
    const parts = splitInstallments(10000, 3);
    expect(parts).toEqual([3334, 3333, 3333]);
    expect(sumCents(parts)).toBe(10000);
  });

  it('coloca os centavos restantes nas primeiras parcelas (RN025)', () => {
    expect(splitInstallments(1001, 4)).toEqual([251, 250, 250, 250]);
  });

  it('mantém a soma exata para combinações variadas', () => {
    for (let count = 1; count <= 48; count += 1) {
      for (const total of [count, 999, 10000, 123457, 99999999]) {
        if (total < count) continue;
        const parts = splitInstallments(total, count);
        expect(parts).toHaveLength(count);
        expect(sumCents(parts)).toBe(total);
        expect(Math.max(...parts) - Math.min(...parts)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('rejeita quantidades e totais inválidos', () => {
    expect(() => splitInstallments(1000, 0)).toThrow(RangeError);
    expect(() => splitInstallments(1000, 1.5)).toThrow(RangeError);
    expect(() => splitInstallments(2, 3)).toThrow(RangeError);
    expect(() => splitInstallments(10.5, 2)).toThrow(RangeError);
  });
});
