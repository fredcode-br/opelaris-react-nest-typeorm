import type { Request, Response } from 'express';
import type { AppConfig } from '../../config/env.js';
import type { IssuedSession } from './sessions.service.js';

export const REFRESH_COOKIE = 'opelaris_refresh';
/** O cookie só é enviado às rotas de autenticação. */
const COOKIE_PATH = '/api/v1/auth';

export function setRefreshCookie(
  response: Response,
  config: AppConfig,
  session: IssuedSession,
): void {
  response.cookie(REFRESH_COOKIE, session.refreshToken, {
    httpOnly: true,
    secure: config.auth.cookieSecure,
    sameSite: 'strict',
    path: COOKIE_PATH,
    // Sem "manter conectado": cookie de sessão do navegador (some ao fechá-lo).
    ...(session.persistent ? { expires: session.expiresAt } : {}),
  });
}

export function clearRefreshCookie(response: Response, config: AppConfig): void {
  response.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure: config.auth.cookieSecure,
    sameSite: 'strict',
    path: COOKIE_PATH,
  });
}

export function readRefreshCookie(request: Request): string | undefined {
  const value: unknown = (request.cookies as Record<string, unknown> | undefined)?.[REFRESH_COOKIE];
  return typeof value === 'string' && value.length > 0 && value.length <= 64 ? value : undefined;
}
