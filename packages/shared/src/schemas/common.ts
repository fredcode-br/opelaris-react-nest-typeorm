import { z } from 'zod';
import { parseIsoDate } from '../dates.js';

export const uuidSchema = z.uuid({ message: 'Identificador inválido.' });

/** Valor monetário positivo em centavos. */
export const positiveCentsSchema = z
  .number({ message: 'Informe um valor.' })
  .int({ message: 'O valor deve estar em centavos.' })
  .positive({ message: 'O valor deve ser maior que zero.' })
  .max(Number.MAX_SAFE_INTEGER, { message: 'Valor muito alto.' });

/** Data financeira no formato "AAAA-MM-DD". */
export const isoDateSchema = z
  .string()
  .refine((value) => parseIsoDate(value) !== null, { message: 'Data inválida.' });

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}
