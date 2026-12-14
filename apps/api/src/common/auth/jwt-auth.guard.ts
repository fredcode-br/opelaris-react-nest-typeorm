import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AuthErrors } from '../../modules/auth/auth-errors.js';
import { SessionsService } from '../../modules/auth/sessions.service.js';
import { AccessTokenService } from './access-token.service.js';
import { IS_PUBLIC_KEY } from './decorators.js';

/**
 * Guard global: toda rota exige access token válido, salvo as marcadas com @Public().
 * Além da assinatura, confere se a sessão continua ativa — logout, troca de senha
 * e exclusão de conta têm efeito imediato, sem esperar o token expirar.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly accessTokens: AccessTokenService,
    private readonly sessions: SessionsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const header = request.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
    const auth = token ? this.accessTokens.verify(token) : null;
    if (!auth || !(await this.sessions.isActive(auth.sessionId, auth.userId)))
      throw AuthErrors.sessionInvalid();

    request.auth = auth;
    return true;
  }
}
