import { randomBytes, randomUUID } from 'node:crypto';
import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { DEFAULT_TIMEZONE } from '@opelaris/shared';
import { DataSource, LessThanOrEqual } from 'typeorm';
import { PasswordHasher } from '../../common/security/password-hasher.js';
import { AuthErrors } from '../auth/auth-errors.js';
import { type AuthResult, AuthService, PRIVACY_POLICY_VERSION } from '../auth/auth.service.js';
import { SessionsService } from '../auth/sessions.service.js';
import { User } from '../users/user.entity.js';
import { Membership, Workspace } from '../workspaces/workspace.entity.js';
import { DemoSeeder } from './demo-seeder.js';

/** RN031: a demonstração dura 24 horas. */
export const DEMO_TTL_MS = 24 * 60 * 60 * 1000;
/** Frequência da limpeza automática das demonstrações expiradas. */
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Ambiente demonstrativo (RF131, RN031, Q-25, L-13): conta temporária e isolada, sem cadastro,
 * com dados fictícios. Some ao sair ou em 24 h (limpeza horária e a cada nova demonstração).
 */
@Injectable()
export class DemoService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DemoService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly dataSource: DataSource,
    private readonly passwords: PasswordHasher,
    private readonly sessions: SessionsService,
    private readonly auth: AuthService,
    private readonly seeder: DemoSeeder,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      this.purgeExpired().catch((error: unknown) =>
        this.logger.error(`Falha na limpeza das demonstrações: ${(error as Error).name}`),
      );
    }, CLEANUP_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async start(userAgent: string | null): Promise<AuthResult> {
    await this.purgeExpired();
    // Senha aleatória descartada: ninguém entra na demonstração com e-mail e senha.
    const passwordHash = await this.passwords.hash(randomBytes(32).toString('base64url'));
    const { user, workspaceId } = await this.dataSource.transaction(async (manager) => {
      const user = await manager.save(
        manager.create(User, {
          fullName: 'Visitante',
          email: `demo-${randomUUID()}@demo.opelaris.invalid`,
          phone: '+5511900000000',
          passwordHash,
          timezone: DEFAULT_TIMEZONE,
          termsAcceptedAt: new Date(),
          privacyPolicyVersion: PRIVACY_POLICY_VERSION,
          emailVerifiedAt: new Date(),
          avatarKey: null,
          isDemo: true,
          demoExpiresAt: new Date(Date.now() + DEMO_TTL_MS),
        }),
      );
      const workspace = await manager.save(
        manager.create(Workspace, { name: 'Demonstração', currency: 'BRL', ownerUserId: user.id }),
      );
      await manager.insert(Membership, {
        workspaceId: workspace.id,
        userId: user.id,
        role: 'owner',
      });
      await manager.query('SELECT seed_default_categories($1)', [workspace.id]);
      return { user, workspaceId: workspace.id };
    });

    try {
      await this.seeder.seed({ userId: user.id, workspaceId, sessionId: 'demo-seed' });
      return await this.dataSource.transaction(async (manager) => {
        // Persistente: reabrir o navegador mantém a demonstração até expirar.
        const session = await this.sessions.create(manager, {
          userId: user.id,
          workspaceId,
          persistent: true,
          userAgent,
        });
        return this.auth.buildResult(user, workspaceId, session, null);
      });
    } catch (error) {
      await this.dataSource.manager.delete(User, { id: user.id });
      throw error;
    }
  }

  /** "Sair da demonstração": apaga tudo na hora (Q-25). Contas reais não passam por aqui. */
  async end(userId: string): Promise<void> {
    const user = await this.dataSource.manager.findOne(User, { where: { id: userId } });
    if (!user?.isDemo) throw AuthErrors.notDemo();
    await this.dataSource.manager.delete(User, { id: userId, isDemo: true });
  }

  /** Apaga as demonstrações expiradas, em cascata (ambiente, sessões e dados). */
  async purgeExpired(): Promise<number> {
    const result = await this.dataSource.manager.delete(User, {
      isDemo: true,
      demoExpiresAt: LessThanOrEqual(new Date()),
    });
    const count = result.affected ?? 0;
    if (count > 0) this.logger.log(`Demonstrações expiradas removidas: ${count}`);
    return count;
  }
}
