import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from './http';

/**
 * Mostra no formulário os erros por campo vindos da API (`details[].path`).
 * Devolve a mensagem geral quando nenhum campo do formulário foi associado.
 */
export function applyApiErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[],
): string | null {
  if (!(error instanceof ApiError)) return 'Ocorreu um erro inesperado. Tente novamente.';
  let matched = false;
  for (const detail of error.details) {
    const field = fields.find((name) => name === detail.path);
    if (field) {
      setError(field, { type: 'server', message: detail.message }, { shouldFocus: !matched });
      matched = true;
    }
  }
  return matched ? null : error.message;
}
