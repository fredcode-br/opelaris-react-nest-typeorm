import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type AuthResponse,
  emailTokenBodySchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '@opelaris/shared';
import type { Request, Response } from 'express';
import type { z } from 'zod';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { CookieCsrfGuard } from '../../common/auth/cookie-csrf.guard.js';
import { AuthRateLimited, CurrentAuth, Public } from '../../common/auth/decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { APP_CONFIG } from '../../config/app-config.module.js';
import type { AppConfig } from '../../config/env.js';
import { AuthErrors } from './auth-errors.js';
import { type AuthResult, AuthService } from './auth.service.js';
import { clearRefreshCookie, readRefreshCookie, setRefreshCookie } from './refresh-cookie.js';

@ApiTags('Autenticação')
@Controller('auth')
export class AuthController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly auth: AuthService,
  ) {}

  @Public()
  @AuthRateLimited()
  @Post('register')
  @ApiOperation({ summary: 'Cria a conta, o ambiente do usuário e inicia a sessão.' })
  async register(
    @Body(new ZodValidationPipe(registerSchema)) body: z.output<typeof registerSchema>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponse> {
    return this.respond(response, await this.auth.register(body, userAgentOf(request)));
  }

  @Public()
  @AuthRateLimited()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Entra com e-mail e senha.' })
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: z.output<typeof loginSchema>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponse> {
    return this.respond(response, await this.auth.login(body, userAgentOf(request)));
  }

  @Public()
  @UseGuards(CookieCsrfGuard)
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Renova o access token usando o cookie de sessão (rotação a cada uso).',
  })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponse> {
    const token = readRefreshCookie(request);
    if (!token) throw AuthErrors.sessionInvalid();
    try {
      return this.respond(response, await this.auth.refresh(token, userAgentOf(request)));
    } catch (error) {
      clearRefreshCookie(response, this.config);
      throw error;
    }
  }

  @Public()
  @UseGuards(CookieCsrfGuard)
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Encerra a sessão deste dispositivo.' })
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.logout(readRefreshCookie(request));
    clearRefreshCookie(response, this.config);
  }

  @Public()
  @Post('verify-email')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Confirma o e-mail com o token recebido.' })
  async verifyEmail(
    @Body(new ZodValidationPipe(emailTokenBodySchema)) body: { token: string },
  ): Promise<void> {
    await this.auth.verifyEmail(body.token);
  }

  @AuthRateLimited()
  @Post('verify-email/resend')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Reenvia o e-mail de confirmação.' })
  async resendVerification(@CurrentAuth() auth: AuthContext): Promise<void> {
    await this.auth.resendVerification(auth.userId);
  }

  @Public()
  @AuthRateLimited()
  @Post('forgot-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Envia o link de recuperação (a resposta não revela se o e-mail existe).',
  })
  async forgotPassword(
    @Body(new ZodValidationPipe(forgotPasswordSchema)) body: { email: string },
  ): Promise<void> {
    await this.auth.forgotPassword(body.email);
  }

  @Public()
  @AuthRateLimited()
  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Define nova senha com o token recebido e encerra todas as sessões.' })
  async resetPassword(
    @Body(new ZodValidationPipe(resetPasswordSchema)) body: z.output<typeof resetPasswordSchema>,
  ): Promise<void> {
    await this.auth.resetPassword(body.token, body.password);
  }

  @Public()
  @Post('confirm-email-change')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Confirma o novo e-mail com o token recebido.' })
  async confirmEmailChange(
    @Body(new ZodValidationPipe(emailTokenBodySchema)) body: { token: string },
  ): Promise<void> {
    await this.auth.confirmEmailChange(body.token);
  }

  private respond(response: Response, result: AuthResult): AuthResponse {
    setRefreshCookie(response, this.config, result.session);
    response.setHeader('Cache-Control', 'no-store');
    return { accessToken: result.accessToken, expiresIn: result.expiresIn, user: result.user };
  }
}

function userAgentOf(request: Request): string | null {
  const value = request.headers['user-agent'];
  return typeof value === 'string' ? value : null;
}
