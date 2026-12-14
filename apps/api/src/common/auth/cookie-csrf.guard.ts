import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { APP_CONFIG } from '../../config/app-config.module.js';
import type { AppConfig } from '../../config/env.js';
import { AuthErrors } from '../../modules/auth/auth-errors.js';

export const CLIENT_HEADER = 'x-opelaris-client';

/**
 * Proteção CSRF dos endpoints que usam o cookie de sessão (renovar e sair), além do
 * SameSite=Strict: exige um cabeçalho próprio (que obriga o preflight do CORS) e,
 * quando o navegador envia Origin, que ela esteja na lista autorizada.
 */
@Injectable()
export class CookieCsrfGuard implements CanActivate {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (request.headers[CLIENT_HEADER] !== 'web') throw AuthErrors.csrf();
    const origin = request.headers.origin;
    if (origin && !this.config.corsOrigins.includes(origin) && origin !== this.config.auth.appUrl) {
      throw AuthErrors.csrf();
    }
    return true;
  }
}
