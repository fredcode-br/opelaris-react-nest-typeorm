import { paginationQuerySchema, positiveCentsSchema } from '@opelaris/shared';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AppException } from '../exceptions/app.exception.js';
import { ZodValidationPipe } from './zod-validation.pipe.js';

describe('ZodValidationPipe', () => {
  it('devolve os dados convertidos quando são válidos', () => {
    const pipe = new ZodValidationPipe(paginationQuerySchema);
    expect(pipe.transform({ page: '2' })).toEqual({ page: 2, pageSize: 20 });
  });

  it('lança VALIDATION_ERROR com o caminho de cada campo inválido', () => {
    const pipe = new ZodValidationPipe(z.object({ amountCents: positiveCentsSchema }));
    try {
      pipe.transform({ amountCents: 10.5 });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(AppException);
      const exception = error as AppException;
      expect(exception.getStatus()).toBe(400);
      expect(exception.code).toBe('VALIDATION_ERROR');
      expect(exception.details).toEqual([
        { path: 'amountCents', message: 'O valor deve estar em centavos.' },
      ]);
    }
  });
});
