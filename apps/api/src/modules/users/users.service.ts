import { randomBytes } from 'node:crypto';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import type { UpdateProfileData, UserProfile } from '@opelaris/shared';
import sharp from 'sharp';
import { DataSource } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import { PasswordHasher } from '../../common/security/password-hasher.js';
import { AuditService } from '../audit/audit.service.js';
import { AuthErrors } from '../auth/auth-errors.js';
import { AuthService } from '../auth/auth.service.js';
import { SessionsService } from '../auth/sessions.service.js';
import { UserTokensService } from '../auth/user-tokens.service.js';
import {
  confirmEmailChangeMail,
  emailChangeRequestedMail,
  passwordChangedMail,
} from '../mail/mail-templates.js';
import { StorageService } from '../storage/storage.service.js';
import { toUserProfile } from './user-profile.js';
import { User } from './user.entity.js';

/** Foto de perfil (L-10): no máximo 256×256 px, convertida para WebP. */
export const AVATAR_SIZE = 256;
export const AVATAR_MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const AVATAR_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly passwords: PasswordHasher,
    private readonly sessions: SessionsService,
    private readonly userTokens: UserTokensService,
    private readonly auth: AuthService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  async getProfile(userId: string): Promise<UserProfile> {
    const manager = this.dataSource.manager;
    const user = await manager.findOneOrFail(User, { where: { id: userId } });
    return toUserProfile(user, await this.userTokens.pendingEmailChange(manager, userId));
  }

  async updateProfile(userId: string, data: UpdateProfileData): Promise<UserProfile> {
    await this.dataSource.manager.update(
      User,
      { id: userId },
      { fullName: data.fullName, phone: data.phone },
    );
    return this.getProfile(userId);
  }

  /** A troca só vale após confirmação no novo endereço; o endereço atual é avisado. */
  async requestEmailChange(
    userId: string,
    newEmail: string,
    currentPassword: string,
  ): Promise<UserProfile> {
    const user = await this.userWithPassword(userId);
    if (user.isDemo) throw AuthErrors.demoRestricted();
    if (!(await this.passwords.verify(user.passwordHash, currentPassword)))
      throw AuthErrors.wrongCurrentPassword();
    if (user.email === newEmail) throw AuthErrors.sameEmail();

    const token = await this.dataSource.transaction(async (manager) => {
      const taken = await manager.exists(User, { where: { email: newEmail } });
      if (taken) throw AuthErrors.newEmailInUse();
      return this.userTokens.issue(manager, userId, 'change_email', newEmail);
    });

    await this.auth.sendSafely(
      confirmEmailChangeMail(
        newEmail,
        user.fullName,
        this.auth.link('confirmar-novo-email', token),
      ),
    );
    await this.auth.sendSafely(emailChangeRequestedMail(user.email, user.fullName));
    return this.getProfile(userId);
  }

  async cancelEmailChange(userId: string): Promise<UserProfile> {
    await this.userTokens.cancel(this.dataSource.manager, userId, 'change_email');
    return this.getProfile(userId);
  }

  /** Troca a senha e encerra as outras sessões (a atual continua). */
  async changePassword(
    userId: string,
    currentSessionId: string,
    currentPassword: string,
    newPassword: string,
  ) {
    const user = await this.userWithPassword(userId);
    if (user.isDemo) throw AuthErrors.demoRestricted();
    if (!(await this.passwords.verify(user.passwordHash, currentPassword)))
      throw AuthErrors.wrongCurrentPassword();

    const passwordHash = await this.passwords.hash(newPassword);
    await this.dataSource.transaction(async (manager) => {
      await manager.update(User, { id: userId }, { passwordHash });
      await this.userTokens.cancel(manager, userId, 'reset_password');
      await this.sessions.revokeAllForUser(manager, userId, 'password_changed', currentSessionId);
    });
    await this.auth.sendSafely(passwordChangedMail(user.email, user.fullName));
  }

  async setAvatar(
    userId: string,
    file: { buffer: Buffer; mimetype: string; size: number } | undefined,
  ) {
    if (!file) {
      throw new AppException('VALIDATION_ERROR', 'Escolha uma imagem.', HttpStatus.BAD_REQUEST, [
        { path: 'file', message: 'Escolha uma imagem.' },
      ]);
    }
    if (!AVATAR_MIME_TYPES.includes(file.mimetype)) throw invalidImage();

    let image: Buffer;
    try {
      image = await sharp(file.buffer, { limitInputPixels: 40_000_000 })
        .rotate()
        .resize(AVATAR_SIZE, AVATAR_SIZE, { fit: 'cover' })
        .webp({ quality: 80 })
        .toBuffer();
    } catch {
      throw invalidImage();
    }

    const key = `avatars/${userId}-${randomBytes(8).toString('hex')}.webp`;
    await this.storage.put(key, image);
    const previous = await this.dataSource.manager.findOneOrFail(User, { where: { id: userId } });
    await this.dataSource.manager.update(User, { id: userId }, { avatarKey: key });
    if (previous.avatarKey) await this.storage.delete(previous.avatarKey);
    return this.getProfile(userId);
  }

  async getAvatar(userId: string): Promise<Buffer | null> {
    const user = await this.dataSource.manager.findOneOrFail(User, { where: { id: userId } });
    return user.avatarKey ? this.storage.get(user.avatarKey) : null;
  }

  async removeAvatar(userId: string): Promise<UserProfile> {
    const user = await this.dataSource.manager.findOneOrFail(User, { where: { id: userId } });
    if (user.avatarKey) {
      await this.dataSource.manager.update(User, { id: userId }, { avatarKey: null });
      await this.storage.delete(user.avatarKey);
    }
    return this.getProfile(userId);
  }

  /**
   * Exclusão imediata e definitiva (Q-9, LGPD): usuário, ambiente, sessões e todos os dados
   * apagados em cascata. Fica só um registro anônimo de que uma conta foi excluída.
   */
  async deleteAccount(userId: string, currentPassword: string): Promise<void> {
    const user = await this.userWithPassword(userId);
    if (user.isDemo) throw AuthErrors.demoRestricted();
    if (!(await this.passwords.verify(user.passwordHash, currentPassword)))
      throw AuthErrors.wrongCurrentPassword();

    await this.dataSource.transaction(async (manager) => {
      await manager.delete(User, { id: userId });
      await this.audit.record(manager, {
        workspaceId: null,
        actorUserId: null,
        entityType: 'user',
        entityId: null,
        action: 'account_deleted',
      });
    });
    if (user.avatarKey) {
      await this.storage.delete(user.avatarKey).catch(() => {
        this.logger.warn('Não foi possível apagar a foto de uma conta excluída.');
      });
    }
  }

  private async userWithPassword(userId: string): Promise<User> {
    const user = await this.dataSource.manager
      .createQueryBuilder(User, 'u')
      .addSelect('u.passwordHash')
      .where('u.id = :userId', { userId })
      .getOne();
    if (!user) throw AuthErrors.sessionInvalid();
    return user;
  }
}

function invalidImage() {
  return new AppException(
    'INVALID_IMAGE',
    'Não foi possível usar esta imagem. Envie uma foto JPG, PNG ou WebP de até 5 MB.',
    HttpStatus.UNPROCESSABLE_ENTITY,
    [{ path: 'file', message: 'Imagem inválida.' }],
  );
}
