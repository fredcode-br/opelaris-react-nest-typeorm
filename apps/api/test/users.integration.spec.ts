import type { NestExpressApplication } from '@nestjs/platform-express';
import type { SessionInfo, UserProfile } from '@opelaris/shared';
import sharp from 'sharp';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  authed,
  count,
  errorCode,
  lastMailTo,
  login,
  PASSWORD,
  registerUser,
  setCookies,
  uniqueEmail,
} from './support/auth-helpers.js';
import { createTestApp } from './support/create-test-app.js';

describe('Perfil, sessões e exclusão de conta (integração com PostgreSQL)', () => {
  let app: NestExpressApplication;
  let db: DataSource;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get(DataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('perfil (RF130)', () => {
    it('atualiza nome e telefone com validação', async () => {
      const user = await registerUser(app);
      const response = await authed(app, user.accessToken)
        .patch('/api/v1/users/me')
        .send({ fullName: 'Nome Novo', phone: '+55 (21) 3265-4321' })
        .expect(200);
      expect(response.body).toMatchObject({ fullName: 'Nome Novo', phone: '+552132654321' });
      await authed(app, user.accessToken)
        .patch('/api/v1/users/me')
        .send({ fullName: 'Nome', phone: '999' })
        .expect(400);
    });

    it('troca de senha exige a senha atual e encerra as outras sessões', async () => {
      const user = await registerUser(app);
      const other = await login(app, user.email);
      const wrong = await authed(app, user.accessToken)
        .post('/api/v1/users/me/password')
        .send({ currentPassword: 'errada', newPassword: 'nova senha segura' })
        .expect(422);
      expect(errorCode(wrong)).toBe('WRONG_PASSWORD');

      await authed(app, user.accessToken)
        .post('/api/v1/users/me/password')
        .send({ currentPassword: PASSWORD, newPassword: 'nova senha segura' })
        .expect(204);
      await authed(app, user.accessToken).get('/api/v1/users/me').expect(200);
      await authed(app, other.accessToken).get('/api/v1/users/me').expect(401);
      expect(lastMailTo(app, user.email).mail?.subject).toBe('Sua senha do Opelaris foi alterada');
      await login(app, user.email, 'nova senha segura');
    });

    it('troca de e-mail só vale após confirmação no novo endereço', async () => {
      const user = await registerUser(app);
      const newEmail = uniqueEmail('novo');
      const requested = await authed(app, user.accessToken)
        .post('/api/v1/users/me/email-change')
        .send({ newEmail, currentPassword: PASSWORD })
        .expect(200);
      expect(requested.body).toMatchObject({ email: user.email, pendingEmail: newEmail });
      expect(lastMailTo(app, user.email).mail?.subject).toBe(
        'Pedido de troca de e-mail no Opelaris',
      );

      const { token } = lastMailTo(app, newEmail);
      expect(token).toHaveLength(43);
      await request(app.getHttpServer())
        .post('/api/v1/auth/confirm-email-change')
        .send({ token })
        .expect(204);
      const me = await authed(app, user.accessToken).get('/api/v1/users/me').expect(200);
      expect(me.body).toMatchObject({ email: newEmail, emailVerified: true, pendingEmail: null });
      await login(app, newEmail);
    });

    it('troca de e-mail pode ser cancelada e recusa e-mail de outra conta', async () => {
      const a = await registerUser(app);
      const b = await registerUser(app);
      const taken = await authed(app, a.accessToken)
        .post('/api/v1/users/me/email-change')
        .send({ newEmail: b.email, currentPassword: PASSWORD })
        .expect(409);
      expect(errorCode(taken)).toBe('EMAIL_IN_USE');

      const same = await authed(app, a.accessToken)
        .post('/api/v1/users/me/email-change')
        .send({ newEmail: a.email, currentPassword: PASSWORD })
        .expect(422);
      expect(errorCode(same)).toBe('SAME_EMAIL');

      const newEmail = uniqueEmail('cancelado');
      await authed(app, a.accessToken)
        .post('/api/v1/users/me/email-change')
        .send({ newEmail, currentPassword: PASSWORD })
        .expect(200);
      const canceled = await authed(app, a.accessToken)
        .delete('/api/v1/users/me/email-change')
        .expect(200);
      expect((canceled.body as UserProfile).pendingEmail).toBeNull();
      const { token } = lastMailTo(app, newEmail);
      await request(app.getHttpServer())
        .post('/api/v1/auth/confirm-email-change')
        .send({ token })
        .expect(422);
    });

    it('foto de perfil: converte para WebP 256×256 e recusa o que não é imagem', async () => {
      const user = await registerUser(app);
      const png = await sharp({
        create: { width: 800, height: 600, channels: 3, background: '#29977c' },
      })
        .png()
        .toBuffer();
      const uploaded = await authed(app, user.accessToken)
        .put('/api/v1/users/me/avatar')
        .attach('file', png, { filename: 'foto.png', contentType: 'image/png' })
        .expect(200);
      expect((uploaded.body as UserProfile).hasAvatar).toBe(true);

      const image = await authed(app, user.accessToken)
        .get('/api/v1/users/me/avatar')
        .buffer(true)
        .parse((res, done) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => done(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect(image.headers['content-type']).toBe('image/webp');
      const metadata = await sharp(image.body as Buffer).metadata();
      expect(metadata).toMatchObject({ format: 'webp', width: 256, height: 256 });

      const fake = await authed(app, user.accessToken)
        .put('/api/v1/users/me/avatar')
        .attach('file', Buffer.from('não sou uma imagem'), {
          filename: 'foto.png',
          contentType: 'image/png',
        })
        .expect(422);
      expect(errorCode(fake)).toBe('INVALID_IMAGE');

      await authed(app, user.accessToken).delete('/api/v1/users/me/avatar').expect(200);
      await authed(app, user.accessToken).get('/api/v1/users/me/avatar').expect(404);
    });
  });

  describe('sessões e isolamento (CT003, RNF002)', () => {
    it('lista dispositivos, marca a sessão atual e encerra outra', async () => {
      const user = await registerUser(app);
      const phone = await login(app, user.email);
      const sessions = (await authed(app, user.accessToken).get('/api/v1/sessions').expect(200))
        .body as SessionInfo[];
      expect(sessions).toHaveLength(2);
      expect(sessions[0]?.current).toBe(true);
      const other = sessions.find((session) => !session.current);
      expect(other?.device).toBe('Chrome no Android');

      await authed(app, user.accessToken).delete(`/api/v1/sessions/${other?.id}`).expect(204);
      await authed(app, phone.accessToken).get('/api/v1/users/me').expect(401);
      await authed(app, user.accessToken).get('/api/v1/users/me').expect(200);
    });

    it('não encerra a sessão de outro usuário (404, sem confirmar existência)', async () => {
      const a = await registerUser(app);
      const b = await registerUser(app);
      const bSessions = (await authed(app, b.accessToken).get('/api/v1/sessions').expect(200))
        .body as SessionInfo[];

      const response = await authed(app, a.accessToken)
        .delete(`/api/v1/sessions/${bSessions[0]?.id}`)
        .expect(404);
      expect(response.body).toEqual({
        error: { code: 'NOT_FOUND', message: 'Sessão não encontrada.' },
      });
      await authed(app, b.accessToken).get('/api/v1/users/me').expect(200);
      await authed(app, a.accessToken).delete('/api/v1/sessions/nao-e-uuid').expect(404);
    });

    it('cada usuário tem o próprio ambiente e só vê os próprios dados', async () => {
      const a = await registerUser(app, { fullName: 'Usuária A' });
      const b = await registerUser(app, { fullName: 'Usuário B' });
      const meA = (await authed(app, a.accessToken).get('/api/v1/users/me').expect(200))
        .body as UserProfile;
      expect(meA).toMatchObject({ id: a.user.id, fullName: 'Usuária A' });
      const aSessions = (await authed(app, a.accessToken).get('/api/v1/sessions').expect(200))
        .body as SessionInfo[];
      expect(aSessions).toHaveLength(1);
      expect(
        await count(
          app,
          'SELECT count(DISTINCT workspace_id)::int AS n FROM memberships WHERE user_id = ANY($1)',
          [[a.user.id, b.user.id]],
        ),
      ).toBe(2);
    });

    it('encerrar as outras sessões mantém a atual', async () => {
      const user = await registerUser(app);
      const other1 = await login(app, user.email);
      const other2 = await login(app, user.email);
      await authed(app, user.accessToken).delete('/api/v1/sessions').expect(204);
      await authed(app, user.accessToken).get('/api/v1/users/me').expect(200);
      await authed(app, other1.accessToken).get('/api/v1/users/me').expect(401);
      await authed(app, other2.accessToken).get('/api/v1/users/me').expect(401);
    });
  });

  describe('exclusão de conta (Q-9, LGPD)', () => {
    it('exige a senha e a palavra EXCLUIR', async () => {
      const user = await registerUser(app);
      await authed(app, user.accessToken)
        .delete('/api/v1/users/me')
        .send({ currentPassword: PASSWORD, confirmation: 'sim' })
        .expect(400);
      await authed(app, user.accessToken)
        .delete('/api/v1/users/me')
        .send({ currentPassword: 'errada', confirmation: 'EXCLUIR' })
        .expect(422);
      await authed(app, user.accessToken).get('/api/v1/users/me').expect(200);
    });

    it('apaga usuário, ambiente, sessões e tokens; mantém só um registro anônimo', async () => {
      const user = await registerUser(app);
      const response = await authed(app, user.accessToken)
        .delete('/api/v1/users/me')
        .send({ currentPassword: PASSWORD, confirmation: 'EXCLUIR' })
        .expect(204);
      expect(setCookies(response)[0]).toMatch(/^opelaris_refresh=;/);

      const id = user.user.id;
      expect(await count(app, 'SELECT count(*)::int AS n FROM users WHERE id = $1', [id])).toBe(0);
      for (const table of ['sessions', 'user_tokens', 'memberships']) {
        expect(
          await count(app, `SELECT count(*)::int AS n FROM ${table} WHERE user_id = $1`, [id]),
          table,
        ).toBe(0);
      }
      expect(
        await count(app, 'SELECT count(*)::int AS n FROM workspaces WHERE owner_user_id = $1', [
          id,
        ]),
      ).toBe(0);

      const [audit] = (await db.query(
        `SELECT workspace_id, actor_user_id, entity_id, changes FROM audit_events
          WHERE action = 'account_deleted' ORDER BY created_at DESC LIMIT 1`,
      )) as Record<string, unknown>[];
      expect(audit).toEqual({
        workspace_id: null,
        actor_user_id: null,
        entity_id: null,
        changes: null,
      });

      await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: user.email, password: PASSWORD })
        .expect(401);
      await authed(app, user.accessToken).get('/api/v1/users/me').expect(401);
    });
  });
});
