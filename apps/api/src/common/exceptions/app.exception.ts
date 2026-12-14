import { HttpException, type HttpStatus } from '@nestjs/common';
import type { ApiErrorDetail } from '@opelaris/shared';

/**
 * Exceção de domínio com código estável e mensagem em pt-BR pronta para o usuário.
 * Use-a em vez das exceções genéricas do Nest, cujas mensagens são técnicas e em inglês.
 */
export class AppException extends HttpException {
  constructor(
    readonly code: string,
    message: string,
    status: HttpStatus,
    readonly details?: ApiErrorDetail[],
  ) {
    super({ code, message, details }, status);
  }
}
