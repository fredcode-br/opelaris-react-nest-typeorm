import type { ApiErrorBody, ApiErrorDetail } from '@opelaris/shared';
import { authSession, CLIENT_HEADER } from './auth-session';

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

export interface ApiRequestInit extends RequestInit {
  /** Resposta binária (ex.: foto de perfil). */
  responseType?: 'json' | 'blob';
}

async function send(path: string, init: ApiRequestInit): Promise<Response> {
  const { responseType, ...requestInit } = init;
  const headers = new Headers(requestInit.headers);
  headers.set('Accept', responseType === 'blob' ? 'image/*' : 'application/json');
  const isForm = typeof FormData !== 'undefined' && requestInit.body instanceof FormData;
  if (requestInit.body !== undefined && !isForm && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const token = authSession.getAccessToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (path.startsWith('/auth/')) {
    for (const [name, value] of Object.entries(CLIENT_HEADER)) headers.set(name, value);
  }

  try {
    return await fetch(`${API_BASE_PATH}${path}`, {
      ...requestInit,
      headers,
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', NETWORK_ERROR_MESSAGE);
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  const body: unknown = await response.json().catch(() => null);
  if (isApiErrorBody(body)) {
    return new ApiError(response.status, body.error.code, body.error.message, body.error.details);
  }
  // 502/503/504 sem o corpo padrão: o proxy ou gateway não alcançou a API.
  if (response.status >= 502 && response.status <= 504) {
    return new ApiError(response.status, 'SERVICE_UNAVAILABLE', UNAVAILABLE_ERROR_MESSAGE);
  }
  return new ApiError(response.status, 'UNKNOWN_ERROR', UNKNOWN_ERROR_MESSAGE);
}

/**
 * Cliente HTTP único da aplicação. Toda chamada à API passa por aqui.
 * Com sessão ativa envia o access token; se ele expirou, renova uma vez e repete.
 */
export async function apiRequest<T>(path: string, init: ApiRequestInit = {}): Promise<T> {
  const hadToken = authSession.getAccessToken() !== null;
  let response = await send(path, init);

  if (response.status === 401 && hadToken && !path.startsWith('/auth/')) {
    if (await authSession.refresh()) response = await send(path, init);
    else if (authSession.getSnapshot().status === 'authenticated') authSession.end('expired');
  }

  if (!response.ok) throw await toApiError(response);
  if (response.status === 204) return undefined as T;
  if (init.responseType === 'blob') return (await response.blob()) as T;
  return (await response.json()) as T;
}
