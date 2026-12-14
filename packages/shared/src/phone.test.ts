import { describe, expect, it } from 'vitest';
import { formatBrazilianPhone, normalizeBrazilianPhone } from './phone.js';

describe('normalizeBrazilianPhone', () => {
  it('aceita celular e fixo com ou sem máscara e +55', () => {
    expect(normalizeBrazilianPhone('(11) 98765-4321')).toBe('+5511987654321');
    expect(normalizeBrazilianPhone('+55 11 98765-4321')).toBe('+5511987654321');
    expect(normalizeBrazilianPhone('5511987654321')).toBe('+5511987654321');
    expect(normalizeBrazilianPhone('11 3265-4321')).toBe('+551132654321');
  });

  it('rejeita DDD, tamanho ou prefixo inválidos', () => {
    expect(normalizeBrazilianPhone('')).toBeNull();
    expect(normalizeBrazilianPhone('987654321')).toBeNull(); // sem DDD
    expect(normalizeBrazilianPhone('(01) 98765-4321')).toBeNull(); // DDD inexistente
    expect(normalizeBrazilianPhone('(11) 88765-4321')).toBeNull(); // celular sem o 9
    expect(normalizeBrazilianPhone('(11) 1265-4321')).toBeNull(); // fixo inválido
    expect(normalizeBrazilianPhone('11 98765-43210')).toBeNull(); // dígitos demais
  });
});

describe('formatBrazilianPhone', () => {
  it('formata celular e fixo', () => {
    expect(formatBrazilianPhone('+5511987654321')).toBe('(11) 98765-4321');
    expect(formatBrazilianPhone('+551132654321')).toBe('(11) 3265-4321');
  });
});
