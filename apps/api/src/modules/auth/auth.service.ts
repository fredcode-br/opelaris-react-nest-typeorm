import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  DEFAULT_TIMEZONE,
  type LoginData,
  type RegisterData,
  type UserProfile,
} from '@opelaris/shared';
import { DataSource, type EntityManager } from 'typeorm';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  AccessTokenService,
} from '../../common/auth/access-token.service.js';
import { PasswordHasher } from '../../common/security/password-hasher.js';
import { APP_CONFIG } from '../../config/app-config.module.js';
import type { AppConfig } from '../../config/env.js';
import { type MailMessage, MailService } from '../mail/mail.service.js';
import { resetPasswordMail, verifyEmailMail } from '../mail/mail-templates.js';
import { toUserProfile } from '../users/user-profile.js';
import { User } from '../users/user.entity.js';
import { Membership, Workspace } from '../workspaces/workspace.entity.js';
import { AuthErrors, isUniqueViolation } from './auth-errors.js';
import { type IssuedSession, SessionsService } from './sessions.service.js';
import { UserTokensService } from './user-tokens.service.js';

/** Versão da política de privacidade aceita no cadastro (LGPD). */
export const PRIVACY_POLICY_VERSION = '2026-12-14';

export interface AuthResult {
  accessToken: string;
  expiresIn: number;
  user: UserProfile;
  session: IssuedSession;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly dataSource: DataSource,
    private readonly passwords: PasswordHasher,
    private readonly accessTokens: AccessTokenService,
    private readonly sessions: SessionsService,
    private readonly userTokens: UserTokensService,
    private readonly mail: MailService,
  ) {}

  /** UC002: cria usuário, ambiente isolado e sessão; envia a confirmação de e-mail (não bloqueante). */
  async register(data: RegisterData, userAgent: string | null): Promise<AuthResult> {
    const passwordHash = await this.passwords.hash(data.password);
    try {
      const { user, workspaceId, session, verifyToken } = await this.dataSource.transaction(
        async (manager) => {
          const user = manager.create(User, {
            fullName: data.fullName,
            email: data.email,
            phone: data.phone,
            passwordHash,
            timezone: DEFAULT_TIMEZONE,
            termsAcceptedAt: new Date(),
            privacyPolicyVersion: PRIVACY_POLICY_VERSION,
            emailVerifiedAt: null,
            avatarKey: null,
          });
          await manager.save(user);
          const workspace = await manager.save(
            manager.create(Workspace, { name: 'Pessoal', currency: 'BRL', ownerUserId: user.id }),
          );
          await manager.insert(Membership, {
            workspaceId: workspace.id,
            userId: user.id,
            role: 'owner',
          });
          // Categorias padrão editáveis (RF021, Q-10), definidas na migration financial-core.
          await manager.query('SELECT seed_default_categories($1)', [workspace.id]);
          const session = await this.sessions.create(manager, {
            userId: user.id,
            workspaceId: workspace.id,
            persistent: data.rememberMe,
            userAgent,
          });
          const verifyToken = await this.userTokens.issue(manager, user.id, 'verify_email');
          return { user, workspaceId: workspace.id, session, verifyToken };
        },
      );

      await this.sendSafely(
        verifyEmailMail(user.email, user.fullName, this.link('confirmar-email', verifyToken)),
      );
      return this.buildResult(user, workspaceId, session, null);
    } catch (error) {
      if (isUniqueViolation(error, 'users_email_unique')) throw AuthErrors.emailInUse();
      throw error;
    }
  }

  async login(data: LoginData, userAgent: string | null): Promise<AuthResult> {
    const user = await this.dataSource.manager
      .createQueryBuilder(User, 'u')
      .addSelect('u.passwordHash')
      .where('u.email = :email', { email: data.email })
      .getOne();

    // Mesmo sem usuário, verifica um hash fictício: o tempo de resposta não revela se o e-mail existe.
    const valid = await this.passwords.verify(user?.passwordHash ?? null, data.password);
    if (!user || !valid || user.isDemo) throw AuthErrors.invalidCredentials();

    return this.dataSource.transaction(async (manager) => {
      const workspaceId = await this.workspaceOf(manager, user.id);
      const session = await this.sessions.create(manager, {
        userId: user.id,
        workspaceId,
        persistent: data.rememberMe,
        userAgent,
      });
      const pendingEmail = await this.userTokens.pendingEmailChange(manager, user.id);
      return this.buildResult(user, workspaceId, session, pendingEmail);
    });
  }

  async refresh(refreshToken: string, userAgent: string | null): Promise<AuthResult> {
    const rotation = await this.sessions.rotate(refreshToken, userAgent);
    if (rotation.status === 'reuse_detected') {
      this.logger.warn('Reutilização de refresh token detectada: sessão revogada.');
    }
    if (rotation.status !== 'rotated') throw AuthErrors.sessionInvalid();

    const manager = this.dataSource.manager;
    const user = await manager.findOne(User, { where: { id: rotation.userId } });
    if (!user) throw AuthErrors.sessionInvalid();
    // RN031: demonstração expirada não renova (a limpeza apaga os dados em seguida).
    if (user.isDemo && (user.demoExpiresAt?.getTime() ?? 0) <= Date.now())
      throw AuthErrors.sessionInvalid();
    const pendingEmail = await this.userTokens.pendingEmailChange(manager, user.id);
    return this.buildResult(user, rotation.workspaceId, rotation.session, pendingEmail);
  }

  async logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    const family = await this.sessions.findFamilyByToken(refreshToken);
    if (family) await this.sessions.revoke(family.userId, family.familyId, 'logout');
  }

  async verifyEmail(token: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const record = await this.userTokens.consume(manager, token, 'verify_email');
      if (!record) throw AuthErrors.invalidLink();
      await manager.update(
        User,
        { id: record.userId },
        { emailVerifiedAt: () => 'COALESCE(email_verified_at, now())' },
      );
    });
  }

  async resendVerification(userId: string): Promise<void> {
    const sent = await this.dataSource.transaction(async (manager) => {
      const user = await manager.findOneOrFail(User, { where: { id: userId } });
      if (user.emailVerifiedAt || user.isDemo) return null;
      const token = await this.userTokens.issue(manager, user.id, 'verify_email');
      return verifyEmailMail(user.email, user.fullName, this.link('confirmar-email', token));
    });
    if (sent) await this.sendSafely(sent);
  }

  /** Sempre responde igual, exista ou não o e-mail (não permite descobrir quem tem conta). */
  async forgotPassword(email: string): Promise<void> {
    const message = await this.dataSource.transaction(async (manager) => {
      const user = await manager.findOne(User, { where: { email } });
      // Demonstração nunca recebe e-mail (Q-25).
      if (!user || user.isDemo) return null;
      const token = await this.userTokens.issue(manager, user.id, 'reset_password');
      return resetPasswordMail(user.email, user.fullName, this.link('redefinir-senha', token));
    });
    if (message) await this.sendSafely(message);
  }

  /** Nova senha por link: encerra todas as sessões (quem pediu entra de novo). */
  async resetPassword(token: string, password: string): Promise<void> {
    const passwordHash = await this.passwords.hash(password);
    await this.dataSource.transaction(async (manager) => {
      const record = await this.userTokens.consume(manager, token, 'reset_password');
      if (!record) throw AuthErrors.invalidLink();
      // Quem recebeu o link no e-mail comprovou ser dono do endereço.
      await manager.update(
        User,
        { id: record.userId },
        {
          passwordHash,
          emailVerifiedAt: () => 'COALESCE(email_verified_at, now())',
        },
      );
      await this.sessions.revokeAllForUser(manager, record.userId, 'password_reset');
    });
  }

  async confirmEmailChange(token: string): Promise<void> {
    try {
      await this.dataSource.transaction(async (manager) => {
        const record = await this.userTokens.consume(manager, token, 'change_email');
        if (!record?.newEmail) throw AuthErrors.invalidLink();
        await manager.update(
          User,
          { id: record.userId },
          { email: record.newEmail, emailVerifiedAt: new Date() },
        );
      });
    } catch (error) {
      if (isUniqueViolation(error, 'users_email_unique')) throw AuthErrors.newEmailInUse();
      throw error;
    }
  }

  private async workspaceOf(manager: EntityManager, userId: string): Promise<string> {
    const membership = await manager.findOneOrFail(Membership, {
      where: { userId },
      order: { createdAt: 'ASC' },
    });
    return membership.workspaceId;
  }

  /** Emite o access token da sessão (também usado ao iniciar a demonstração). */
  buildResult(
    user: User,
    workspaceId: string,
    session: IssuedSession,
    pendingEmail: string | null,
  ): AuthResult {
    return {
      accessToken: this.accessTokens.sign({
        userId: user.id,
        workspaceId,
        sessionId: session.familyId,
      }),
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      user: toUserProfile(user, pendingEmail),
      session,
    };
  }

  /** Links com o token no fragmento (#): não vai para servidores nem para o cabeçalho Referer. */
  link(path: string, token: string): string {
    return `${this.config.auth.appUrl}/${path}#token=${token}`;
  }

  /** Falha de envio não desfaz o cadastro/pedido: registra e segue (o usuário pode reenviar). */
  async sendSafely(message: MailMessage): Promise<void> {
    try {
      await this.mail.send(message);
    } catch (error) {
      this.logger.error(`Falha ao enviar e-mail: ${(error as Error).name}`);
    }
  }
}
