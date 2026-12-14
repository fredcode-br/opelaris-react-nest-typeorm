import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { SessionInfo } from '@opelaris/shared';
import { DataSource, type EntityManager, IsNull } from 'typeorm';
import { generateOpaqueToken, hashToken } from '../../common/security/tokens.js';
import { type SessionRevokedReason, Session } from './session.entity.js';
import { describeUserAgent } from './user-agent.js';

/** "Manter conectado": 30 dias, renovados a cada uso. Sem a opção: 12 h no total. */
export const PERSISTENT_SESSION_MS = 30 * 24 * 60 * 60 * 1000;
export const TEMPORARY_SESSION_MS = 12 * 60 * 60 * 1000;
/**
 * Janela em que um token recém-rotacionado ainda pode chegar (requisições simultâneas,
 * reenvio de rede). Nela o pedido é recusado sem revogar a sessão; depois, é tratado como roubo.
 */
const ROTATION_GRACE_MS = 15_000;

export interface IssuedSession {
  familyId: string;
  refreshToken: string;
  persistent: boolean;
  expiresAt: Date;
}

export type RotationResult =
  | { status: 'rotated'; session: IssuedSession; userId: string; workspaceId: string }
  | { status: 'invalid' }
  | { status: 'reuse_detected' };

@Injectable()
export class SessionsService {
  constructor(private readonly dataSource: DataSource) {}

  async create(
    manager: EntityManager,
    params: { userId: string; workspaceId: string; persistent: boolean; userAgent: string | null },
  ): Promise<IssuedSession> {
    const refreshToken = generateOpaqueToken();
    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + (params.persistent ? PERSISTENT_SESSION_MS : TEMPORARY_SESSION_MS),
    );
    const familyId = randomUUID();
    await manager.insert(Session, {
      familyId,
      userId: params.userId,
      workspaceId: params.workspaceId,
      refreshTokenHash: hashToken(refreshToken),
      persistent: params.persistent,
      userAgent: params.userAgent?.slice(0, 255) ?? null,
      lastUsedAt: now,
      expiresAt,
    });
    return { familyId, refreshToken, persistent: params.persistent, expiresAt };
  }

  /** Troca o refresh token por um novo (rotação a cada uso), com detecção de reutilização. */
  rotate(refreshToken: string, userAgent: string | null): Promise<RotationResult> {
    return this.dataSource.transaction(async (manager) => {
      const current = await manager.findOne(Session, {
        where: { refreshTokenHash: hashToken(refreshToken) },
        lock: { mode: 'pessimistic_write' },
      });
      const now = new Date();
      if (!current || current.revokedAt || current.expiresAt <= now) return { status: 'invalid' };

      if (current.rotatedAt) {
        if (now.getTime() - current.rotatedAt.getTime() <= ROTATION_GRACE_MS)
          return { status: 'invalid' };
        await this.revokeFamilyWith(manager, current.familyId, 'reuse_detected');
        return { status: 'reuse_detected' };
      }

      const nextToken = generateOpaqueToken();
      const expiresAt = current.persistent
        ? new Date(now.getTime() + PERSISTENT_SESSION_MS)
        : current.expiresAt;
      await manager.update(Session, { id: current.id }, { rotatedAt: now });
      await manager.insert(Session, {
        familyId: current.familyId,
        userId: current.userId,
        workspaceId: current.workspaceId,
        refreshTokenHash: hashToken(nextToken),
        persistent: current.persistent,
        userAgent: userAgent?.slice(0, 255) ?? current.userAgent,
        lastUsedAt: now,
        expiresAt,
      });
      return {
        status: 'rotated',
        userId: current.userId,
        workspaceId: current.workspaceId,
        session: {
          familyId: current.familyId,
          refreshToken: nextToken,
          persistent: current.persistent,
          expiresAt,
        },
      };
    });
  }

  /** Família ativa = existe um token vigente (não rotacionado, não revogado, não expirado). */
  async isActive(familyId: string, userId: string): Promise<boolean> {
    const rows: unknown[] = await this.dataSource.query(
      `SELECT 1 FROM sessions
        WHERE family_id = $1 AND user_id = $2
          AND rotated_at IS NULL AND revoked_at IS NULL AND expires_at > now()
        LIMIT 1`,
      [familyId, userId],
    );
    return rows.length > 0;
  }

  async findFamilyByToken(
    refreshToken: string,
  ): Promise<{ familyId: string; userId: string } | null> {
    const session = await this.dataSource.manager.findOne(Session, {
      where: { refreshTokenHash: hashToken(refreshToken) },
      select: { familyId: true, userId: true },
    });
    return session ? { familyId: session.familyId, userId: session.userId } : null;
  }

  async list(userId: string, currentFamilyId: string): Promise<SessionInfo[]> {
    const rows: {
      family_id: string;
      user_agent: string | null;
      persistent: boolean;
      last_used_at: Date;
      created_at: Date;
    }[] = await this.dataSource.query(
      `SELECT s.family_id, s.user_agent, s.persistent, s.last_used_at,
              (SELECT min(f.created_at) FROM sessions f WHERE f.family_id = s.family_id) AS created_at
         FROM sessions s
        WHERE s.user_id = $1 AND s.rotated_at IS NULL AND s.revoked_at IS NULL AND s.expires_at > now()
        ORDER BY (s.family_id = $2) DESC, s.last_used_at DESC`,
      [userId, currentFamilyId],
    );
    return rows.map((row) => ({
      id: row.family_id,
      device: describeUserAgent(row.user_agent),
      createdAt: new Date(row.created_at).toISOString(),
      lastUsedAt: new Date(row.last_used_at).toISOString(),
      persistent: row.persistent,
      current: row.family_id === currentFamilyId,
    }));
  }

  /** Revoga uma sessão do próprio usuário. Devolve false se não existir (ou for de outro usuário). */
  async revoke(userId: string, familyId: string, reason: SessionRevokedReason): Promise<boolean> {
    const result = await this.dataSource.manager.update(
      Session,
      { userId, familyId, revokedAt: IsNull() },
      { revokedAt: new Date(), revokedReason: reason },
    );
    return (result.affected ?? 0) > 0;
  }

  async revokeAllForUser(
    manager: EntityManager,
    userId: string,
    reason: SessionRevokedReason,
    exceptFamilyId?: string,
  ): Promise<void> {
    const query = manager
      .createQueryBuilder()
      .update(Session)
      .set({ revokedAt: () => 'now()', revokedReason: reason })
      .where('user_id = :userId AND revoked_at IS NULL', { userId });
    if (exceptFamilyId) query.andWhere('family_id <> :exceptFamilyId', { exceptFamilyId });
    await query.execute();
  }

  private async revokeFamilyWith(
    manager: EntityManager,
    familyId: string,
    reason: SessionRevokedReason,
  ) {
    await manager.update(
      Session,
      { familyId, revokedAt: IsNull() },
      { revokedAt: new Date(), revokedReason: reason },
    );
  }
}
