import type { ValueTransformer } from 'typeorm';

/** Converte `bigint` do PostgreSQL (texto) em centavos inteiros seguros, e vice-versa. */
export function toCents(value: string | number | bigint | null | undefined): number {
  if (value === null || value === undefined) return 0;
  const cents = typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError('Valor monetário fora do intervalo seguro.');
  }
  return cents;
}

export const centsTransformer: ValueTransformer = {
  to: (value: number | null | undefined) =>
    value === null || value === undefined ? value : String(value),
  from: (value: string | null) => (value === null ? null : toCents(value)),
};
