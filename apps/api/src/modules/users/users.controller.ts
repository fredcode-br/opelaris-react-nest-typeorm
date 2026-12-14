import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Patch,
  Post,
  Put,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  changeEmailSchema,
  changePasswordSchema,
  deleteAccountSchema,
  updateProfileSchema,
  type UserProfile,
} from '@opelaris/shared';
import type { Response } from 'express';
import type { z } from 'zod';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { CurrentAuth } from '../../common/auth/decorators.js';
import { AppException } from '../../common/exceptions/app.exception.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { APP_CONFIG } from '../../config/app-config.module.js';
import type { AppConfig } from '../../config/env.js';
import { clearRefreshCookie } from '../auth/refresh-cookie.js';
import { AVATAR_MAX_UPLOAD_BYTES, UsersService } from './users.service.js';

/** Campos usados do arquivo recebido pelo multer (armazenado em memória). */
interface UploadedImage {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

@ApiTags('Perfil')
@ApiBearerAuth()
@Controller('users/me')
export class UsersController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly users: UsersService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Dados do usuário autenticado.' })
  me(@CurrentAuth() auth: AuthContext): Promise<UserProfile> {
    return this.users.getProfile(auth.userId);
  }

  @Patch()
  @ApiOperation({ summary: 'Atualiza nome e telefone.' })
  update(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(updateProfileSchema)) body: z.output<typeof updateProfileSchema>,
  ): Promise<UserProfile> {
    return this.users.updateProfile(auth.userId, body);
  }

  @Post('email-change')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Pede a troca de e-mail (confirmada pelo link enviado ao novo endereço).',
  })
  requestEmailChange(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(changeEmailSchema)) body: z.output<typeof changeEmailSchema>,
  ): Promise<UserProfile> {
    return this.users.requestEmailChange(auth.userId, body.newEmail, body.currentPassword);
  }

  @Delete('email-change')
  @ApiOperation({ summary: 'Cancela a troca de e-mail pendente.' })
  cancelEmailChange(@CurrentAuth() auth: AuthContext): Promise<UserProfile> {
    return this.users.cancelEmailChange(auth.userId);
  }

  @Post('password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Troca a senha e encerra as outras sessões.' })
  async changePassword(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(changePasswordSchema)) body: z.output<typeof changePasswordSchema>,
  ): Promise<void> {
    await this.users.changePassword(
      auth.userId,
      auth.sessionId,
      body.currentPassword,
      body.newPassword,
    );
  }

  @Put('avatar')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Envia a foto de perfil (JPG, PNG ou WebP, até 5 MB).' })
  @UseInterceptors(
    // Sem `dest`, o multer guarda o arquivo em memória (só passa para o disco após validação).
    FileInterceptor('file', {
      limits: { fileSize: AVATAR_MAX_UPLOAD_BYTES, files: 1 },
    }),
  )
  setAvatar(
    @CurrentAuth() auth: AuthContext,
    @UploadedFile() file: UploadedImage | undefined,
  ): Promise<UserProfile> {
    return this.users.setAvatar(auth.userId, file);
  }

  @Get('avatar')
  @ApiOperation({ summary: 'Foto de perfil (WebP).' })
  async getAvatar(@CurrentAuth() auth: AuthContext, @Res() response: Response): Promise<void> {
    const image = await this.users.getAvatar(auth.userId);
    if (!image) throw new AppException('NOT_FOUND', 'Sem foto de perfil.', HttpStatus.NOT_FOUND);
    response.setHeader('Content-Type', 'image/webp');
    response.setHeader('Cache-Control', 'private, no-cache');
    response.send(image);
  }

  @Delete('avatar')
  @ApiOperation({ summary: 'Remove a foto de perfil.' })
  removeAvatar(@CurrentAuth() auth: AuthContext): Promise<UserProfile> {
    return this.users.removeAvatar(auth.userId);
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Exclui a conta e todos os dados, imediatamente (requer a senha).' })
  async deleteAccount(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(deleteAccountSchema)) body: z.output<typeof deleteAccountSchema>,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.users.deleteAccount(auth.userId, body.currentPassword);
    clearRefreshCookie(response, this.config);
  }
}
