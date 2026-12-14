import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { SessionInfo } from '@opelaris/shared';
import { DataSource } from 'typeorm';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { CurrentAuth } from '../../common/auth/decorators.js';
import { AppException } from '../../common/exceptions/app.exception.js';
import { SessionsService } from './sessions.service.js';

@ApiTags('Sessões')
@ApiBearerAuth()
@Controller('sessions')
export class SessionsController {
  constructor(
    private readonly sessions: SessionsService,
    private readonly dataSource: DataSource,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Lista as sessões ativas (dispositivos conectados).' })
  list(@CurrentAuth() auth: AuthContext): Promise<SessionInfo[]> {
    return this.sessions.list(auth.userId, auth.sessionId);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Encerra todas as outras sessões.' })
  async revokeOthers(@CurrentAuth() auth: AuthContext): Promise<void> {
    await this.sessions.revokeAllForUser(
      this.dataSource.manager,
      auth.userId,
      'revoked_by_user',
      auth.sessionId,
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Encerra uma sessão. Sessões de outros usuários respondem 404.' })
  async revoke(
    @CurrentAuth() auth: AuthContext,
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND })) id: string,
  ): Promise<void> {
    const revoked = await this.sessions.revoke(auth.userId, id, 'revoked_by_user');
    if (!revoked)
      throw new AppException('NOT_FOUND', 'Sessão não encontrada.', HttpStatus.NOT_FOUND);
  }
}
