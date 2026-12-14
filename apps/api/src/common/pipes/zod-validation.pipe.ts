import { HttpStatus, type PipeTransform } from '@nestjs/common';
import type { z } from 'zod';
import { AppException } from '../exceptions/app.exception.js';

/**
 * Valida a entrada com um esquema Zod de `@opelaris/shared` (mesmo esquema usado
 * nos formulários do frontend). Uso: `@Body(new ZodValidationPipe(schema)) dto`.
 */
export class ZodValidationPipe<TSchema extends z.ZodType> implements PipeTransform<
  unknown,
  z.output<TSchema>
> {
  constructor(private readonly schema: TSchema) {}

  transform(value: unknown): z.output<TSchema> {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;

    throw new AppException(
      'VALIDATION_ERROR',
      'Alguns dados estão inválidos. Revise os campos indicados.',
      HttpStatus.BAD_REQUEST,
      result.error.issues.map((issue) => ({
        path: issue.path.map(String).join('.'),
        message: issue.message,
      })),
    );
  }
}
