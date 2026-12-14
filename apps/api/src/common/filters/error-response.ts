import { HttpException, HttpStatus } from '@nestjs/common';
import type { ApiErrorBody } from '@opelaris/shared';
import { AppException } from '../exceptions/app.exception.js';

const BAD_REQUEST_ERROR = { code: 'BAD_REQUEST', message: 'A requisição é inválida.' };

const DEFAULT_ERRORS: Partial<Record<number, { code: string; message: string }>> = {
  [HttpStatus.BAD_REQUEST]: BAD_REQUEST_ERROR,
  [HttpStatus.UNAUTHORIZED]: {
    code: 'UNAUTHORIZED',
    message: 'Sua sessão expirou ou não é válida. Entre novamente.',
  },
  [HttpStatus.FORBIDDEN]: {
    code: 'FORBIDDEN',
    message: 'Você não tem permissão para realizar esta ação.',
  },
  [HttpStatus.NOT_FOUND]: { code: 'NOT_FOUND', message: 'Recurso não encontrado.' },
  [HttpStatus.METHOD_NOT_ALLOWED]: {
    code: 'METHOD_NOT_ALLOWED',
    message: 'Operação não permitida para este recurso.',
  },
  [HttpStatus.CONFLICT]: {
    code: 'CONFLICT',
    message: 'A operação conflita com o estado atual dos dados.',
  },
  [HttpStatus.PAYLOAD_TOO_LARGE]: {
    code: 'PAYLOAD_TOO_LARGE',
    message: 'Os dados enviados são grandes demais.',
  },
  [HttpStatus.UNPROCESSABLE_ENTITY]: {
    code: 'UNPROCESSABLE_ENTITY',
    message: 'Não foi possível processar os dados enviados.',
  },
  [HttpStatus.TOO_MANY_REQUESTS]: {
    code: 'TOO_MANY_REQUESTS',
    message: 'Muitas tentativas em pouco tempo. Aguarde um momento e tente novamente.',
  },
  [HttpStatus.SERVICE_UNAVAILABLE]: {
    code: 'SERVICE_UNAVAILABLE',
    message: 'Serviço temporariamente indisponível. Tente novamente em instantes.',
  },
};

const INTERNAL_ERROR = {
  code: 'INTERNAL_ERROR',
  message: 'Ocorreu um erro inesperado. Tente novamente em instantes.',
};

/**
 * Converte qualquer exceção no formato padrão `{ error: { code, message, details } }`.
 * Mensagens técnicas (stack, SQL, mensagens em inglês do framework) nunca chegam ao cliente.
 */
export function toErrorResponse(exception: unknown): { status: number; body: ApiErrorBody } {
  if (exception instanceof AppException) {
    return {
      status: exception.getStatus(),
      body: {
        error: {
          code: exception.code,
          message: exception.message,
          ...(exception.details ? { details: exception.details } : {}),
        },
      },
    };
  }

  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const fallback = status >= 500 ? INTERNAL_ERROR : { code: 'HTTP_ERROR', message: 'Erro.' };
    return { status, body: { error: DEFAULT_ERRORS[status] ?? fallback } };
  }

  // Erros de cliente gerados por middlewares do Express (ex.: body-parser: JSON malformado,
  // corpo grande demais) seguem o padrão http-errors: `status` 4xx e `expose: true`.
  const clientStatus = getExposedClientStatus(exception);
  if (clientStatus !== null) {
    return {
      status: clientStatus,
      body: { error: DEFAULT_ERRORS[clientStatus] ?? BAD_REQUEST_ERROR },
    };
  }

  return { status: HttpStatus.INTERNAL_SERVER_ERROR, body: { error: INTERNAL_ERROR } };
}

function getExposedClientStatus(exception: unknown): number | null {
  if (typeof exception !== 'object' || exception === null) return null;
  const { status, expose } = exception as { status?: unknown; expose?: unknown };
  return typeof status === 'number' && status >= 400 && status < 500 && expose === true
    ? status
    : null;
}
