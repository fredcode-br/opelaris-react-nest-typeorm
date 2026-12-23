import {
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
import type { AuthResponse } from '@opelaris/shared';
import type { Request, Response } from 'express';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { CookieCsrfGuard } from '../../common/auth/cookie-csrf.guard.js';
import { AuthRateLimited, CurrentAuth, Public } from '../../common/auth/decorators.js';
import { APP_CONFIG } from '../../config/app-config.module.js';
import type { AppConfig } from '../../config/env.js';
import { clearRefreshCookie, setRefreshCookie } from '../auth/refresh-cookie.js';
import { DemoService } from './demo.service.js';

/** Sob /auth: o cookie de sessão só é enviado a essas rotas. */
@ApiTags('Demonstração')
@Controller('auth/demo')
export class DemoController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly demo: DemoService,
  ) {}

  // Sem corpo JSON, um formulário de outro site poderia trocar a sessão da pessoa pela demo.
  @Public()
  @AuthRateLimited()
  @UseGuards(CookieCsrfGuard)
  @Post()
  @ApiOperation({ summary: 'Cria uma demonstração com dados fictícios e entra nela (RF131).' })
  async start(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponse> {
    const userAgent = request.headers['user-agent'];
    const result = await this.demo.start(typeof userAgent === 'string' ? userAgent : null);
    setRefreshCookie(response, this.config, result.session);
    response.setHeader('Cache-Control', 'no-store');
    return { accessToken: result.accessToken, expiresIn: result.expiresIn, user: result.user };
  }

  @ApiBearerAuth()
  @Post('end')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Sai da demonstração e apaga todos os dados dela.' })
  async end(
    @CurrentAuth() auth: AuthContext,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.demo.end(auth.userId);
    clearRefreshCookie(response, this.config);
  }
}
