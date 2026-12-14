import type { ApiErrorBody, ApiErrorDetail } from '@opelaris/shared';

export const API_BASE_PATH = '/api/v1';

const NETWORK_ERROR_MESSAGE =
  'Não foi possível conectar ao Opelaris. Verifique sua conexão e tente novamente.';
const UNAVAILABLE_ERROR_MESSAGE =
  'O servidor do Opelaris está indisponível no momento. Tente novamente em instantes.';
const UNKNOWN_ERROR_MESSAGE = 'Ocorreu um erro inesperado. Tente novamente em instantes.';

/** Erro de API já traduzido para o usuário (mensagem em pt-BR vinda do backend). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: ApiErrorDetail[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null || !('error' in value)) return false;
  const { error } = value as { error: unknown };
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { code?: unknown }).code === 'string' &&
    typeof (error as { message?: unknown }).message === 'string'
  );
}

/** Cliente HTTP único da aplicação. Toda chamada à API passa por aqui. */
export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_PATH}${path}`, {
      ...init,
      headers,
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', NETWORK_ERROR_MESSAGE);
  }

  if (response.status === 204) return undefined as T;

  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    if (isApiErrorBody(body)) {
      throw new ApiError(response.status, body.error.code, body.error.message, body.error.details);
    }
    // 502/503/504 sem o corpo padrão: o proxy ou gateway não alcançou a API.
    if (response.status >= 502 && response.status <= 504) {
      throw new ApiError(response.status, 'SERVICE_UNAVAILABLE', UNAVAILABLE_ERROR_MESSAGE);
    }
    throw new ApiError(response.status, 'UNKNOWN_ERROR', UNKNOWN_ERROR_MESSAGE);
  }
  return body as T;
}
