import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { APP_CONFIG } from '../../config/app-config.module.js';
import type { AppConfig } from '../../config/env.js';
import type { AuthContext } from './auth-context.js';

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
const ISSUER = 'opelaris';
const AUDIENCE = 'opelaris-web';

interface AccessTokenPayload {
  sub: string;
  wid: string;
  sid: string;
}

/** Access token JWT (HS256, 15 min). Guardado só em memória pelo frontend. */
@Injectable()
export class AccessTokenService {
  private readonly jwt: JwtService;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.jwt = new JwtService({
      secret: config.auth.jwtAccessSecret,
      signOptions: {
        algorithm: 'HS256',
        expiresIn: ACCESS_TOKEN_TTL_SECONDS,
        issuer: ISSUER,
        audience: AUDIENCE,
      },
      verifyOptions: { algorithms: ['HS256'], issuer: ISSUER, audience: AUDIENCE },
    });
  }

  sign(context: AuthContext): string {
    const payload: AccessTokenPayload = {
      sub: context.userId,
      wid: context.workspaceId,
      sid: context.sessionId,
    };
    return this.jwt.sign(payload);
  }

  /** Devolve o contexto ou null se o token for inválido, expirado ou adulterado. */
  verify(token: string): AuthContext | null {
    try {
      const payload = this.jwt.verify<AccessTokenPayload & { exp: number }>(token);
      if (!payload.sub || !payload.wid || !payload.sid) return null;
      return { userId: payload.sub, workspaceId: payload.wid, sessionId: payload.sid };
    } catch {
      return null;
    }
  }
}
