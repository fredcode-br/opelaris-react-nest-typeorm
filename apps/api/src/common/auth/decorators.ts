import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from './auth-context.js';

export const IS_PUBLIC_KEY = 'opelaris:isPublic';
export const AUTH_RATE_LIMITED_KEY = 'opelaris:authRateLimited';

/** Rota acessível sem login. Todas as demais exigem access token válido. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Aplica o limite estrito de tentativas (login, cadastro, recuperação de senha). */
export const AuthRateLimited = () => SetMetadata(AUTH_RATE_LIMITED_KEY, true);

/** Injeta o contexto de autenticação no handler. */
export const CurrentAuth = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthContext => {
    const request = context.switchToHttp().getRequest<Request>();
    if (!request.auth) throw new Error('CurrentAuth usado em rota pública.');
    return request.auth;
  },
);
