import { Injectable } from '@nestjs/common';
import { type EntityManager, IsNull } from 'typeorm';
import { generateOpaqueToken, hashToken } from '../../common/security/tokens.js';
import { USER_TOKEN_TTL_MS, UserToken, type UserTokenPurpose } from './user-token.entity.js';

/** Tokens de uso único enviados por e-mail (confirmação, recuperação, troca de e-mail — RN029). */
@Injectable()
export class UserTokensService {
  /** Emite um novo token e invalida os anteriores ainda não usados do mesmo tipo. */
  async issue(
    manager: EntityManager,
    userId: string,
    purpose: UserTokenPurpose,
    newEmail: string | null = null,
  ): Promise<string> {
    await manager.delete(UserToken, { userId, purpose, usedAt: IsNull() });
    const token = generateOpaqueToken();
    await manager.insert(UserToken, {
      userId,
      purpose,
      tokenHash: hashToken(token),
      newEmail,
      expiresAt: new Date(Date.now() + USER_TOKEN_TTL_MS[purpose]),
    });
    return token;
  }

  /** Consome o token (uso único). Devolve null se não existir, já tiver sido usado ou expirado. */
  async consume(
    manager: EntityManager,
    token: string,
    purpose: UserTokenPurpose,
  ): Promise<UserToken | null> {
    const record = await manager.findOne(UserToken, {
      where: { tokenHash: hashToken(token), purpose },
      lock: { mode: 'pessimistic_write' },
    });
    if (!record || record.usedAt || record.expiresAt <= new Date()) return null;
    await manager.update(UserToken, { id: record.id }, { usedAt: new Date() });
    return record;
  }

  async pendingEmailChange(manager: EntityManager, userId: string): Promise<string | null> {
    const record = await manager
      .createQueryBuilder(UserToken, 't')
      .where(
        't.user_id = :userId AND t.purpose = :purpose AND t.used_at IS NULL AND t.expires_at > now()',
        {
          userId,
          purpose: 'change_email',
        },
      )
      .orderBy('t.created_at', 'DESC')
      .getOne();
    return record?.newEmail ?? null;
  }

  async cancel(manager: EntityManager, userId: string, purpose: UserTokenPurpose): Promise<void> {
    await manager.delete(UserToken, { userId, purpose, usedAt: IsNull() });
  }
}
