import type { NestExpressApplication } from '@nestjs/platform-express';
import type { AuthResponse, UserProfile } from '@opelaris/shared';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MailService } from '../src/modules/mail/mail.service.js';
import {
  authed,
  count,
  errorCode,
  lastMailTo,
  login,
  PASSWORD,
  refresh,
  refreshCookieFrom,
  registerUser,
  setCookies,
  uniqueEmail,
} from './support/auth-helpers.js';
import { createTestApp } from './support/create-test-app.js';

describe('Autenticação (integração com PostgreSQL)', () => {
  let app: NestExpressApplication;
  let db: DataSource;
  const server = () => app.getHttpServer();

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get(DataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('cadastro (UC002, CT004)', () => {
    it('cria usuário, ambiente isolado e sessão; nunca devolve a senha', async () => {
      const email = uniqueEmail('Cadastro').toUpperCase();
      const response = await request(server())
        .post('/api/v1/auth/register')
        .send({
          fullName: '  Ana   Souza ',
          email,
          phone: '11 98765-4321',
          password: PASSWORD,
          acceptTerms: true,
        })
        .expect(201);

      const body = response.body as AuthResponse;
      expect(body.user).toMatchObject({
        fullName: 'Ana Souza',
        email: email.toLowerCase(),
        phone: '+5511987654321',
        emailVerified: false,
        hasAvatar: false,
        pendingEmail: null,
      });
      expect(body.accessToken).toMatch(/^ey/);
      expect(body.expiresIn).toBe(900);
      expect(JSON.stringify(body)).not.toMatch(/password|hash/i);
      expect(response.headers['cache-control']).toBe('no-store');

      const [cookie] = setCookies(response);
      expect(cookie).toMatch(/^opelaris_refresh=[\w-]{43};/);
      expect(cookie).toMatch(/HttpOnly/);
      expect(cookie).toMatch(/SameSite=Strict/);
      expect(cookie).toMatch(/Path=\/api\/v1\/auth/);
      expect(cookie).not.toMatch(/Expires/); // sem "manter conectado": cookie de sessão

      const [row] = (await db.query(
        `SELECT u.password_hash, u.terms_accepted_at, w.currency, m.role
           FROM users u
           JOIN workspaces w ON w.owner_user_id = u.id
           JOIN memberships m ON m.user_id = u.id AND m.workspace_id = w.id
          WHERE u.id = $1`,
        [body.user.id],
      )) as { password_hash: string; terms_accepted_at: Date; currency: string; role: string }[];
      expect(row?.password_hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
      expect(row?.terms_accepted_at).toBeInstanceOf(Date);
      expect(row).toMatchObject({ currency: 'BRL', role: 'owner' });
    });

    it('envia a confirmação de e-mail com link de uso único (só o hash fica no banco)', async () => {
      const user = await registerUser(app);
      const { mail, token } = lastMailTo(app, user.email);
      expect(mail?.subject).toBe('Confirme seu e-mail no Opelaris');
      expect(mail?.text).toContain('http://localhost:5173/confirmar-email#token=');
      expect(token).toHaveLength(43);
      const rows = (await db.query('SELECT token_hash FROM user_tokens WHERE user_id = $1', [
        user.user.id,
      ])) as { token_hash: string }[];
      expect(rows).toHaveLength(1);
      expect(rows[0]?.token_hash).not.toBe(token);
    });

    it('"manter conectado" gera cookie persistente de 30 dias', async () => {
      const user = await registerUser(app, { rememberMe: true });
      const response = await refresh(app, user.cookie).expect(200);
      const cookie = setCookies(response)[0] ?? '';
      const expires = Date.parse(/Expires=([^;]+)/.exec(cookie)?.[1] ?? '');
      const days = (expires - Date.now()) / 86_400_000;
      expect(days).toBeGreaterThan(29.9);
      expect(days).toBeLessThanOrEqual(30);
    });

    it('recusa e-mail já cadastrado sem criar outro usuário', async () => {
      const user = await registerUser(app);
      const response = await request(server())
        .post('/api/v1/auth/register')
        .send({
          fullName: 'Outra Pessoa',
          email: user.email.toUpperCase(),
          phone: '11987654321',
          password: PASSWORD,
          acceptTerms: true,
        })
        .expect(409);
      expect(response.body).toEqual({
        error: {
          code: 'EMAIL_IN_USE',
          message: 'Este e-mail já está cadastrado. Entre ou recupere sua senha.',
          details: [{ path: 'email', message: 'Este e-mail já está cadastrado.' }],
        },
      });
      expect(
        await count(app, 'SELECT count(*)::int AS n FROM users WHERE email = $1', [user.email]),
      ).toBe(1);
    });

    it('valida os dados com mensagens em pt-BR e exige consentimento', async () => {
      const response = await request(server())
        .post('/api/v1/auth/register')
        .send({ fullName: '', email: 'x', phone: '123', password: 'curta', acceptTerms: false })
        .expect(400);
      const details = (response.body as { error: { details: { path: string }[] } }).error.details;
      expect(details.map((detail) => detail.path).sort()).toEqual([
        'acceptTerms',
        'email',
        'fullName',
        'password',
        'phone',
      ]);
    });
  });

  describe('login', () => {
    it('entra com o e-mail em qualquer caixa', async () => {
      const user = await registerUser(app);
      const { accessToken } = await login(app, user.email.toUpperCase());
      const me = await authed(app, accessToken).get('/api/v1/users/me').expect(200);
      expect((me.body as UserProfile).email).toBe(user.email);
    });

    it('mesma resposta para senha errada e e-mail inexistente (CT004)', async () => {
      const user = await registerUser(app);
      const wrong = await request(server())
        .post('/api/v1/auth/login')
        .send({ email: user.email, password: 'errada' })
        .expect(401);
      const unknown = await request(server())
        .post('/api/v1/auth/login')
        .send({ email: uniqueEmail('inexistente'), password: 'errada' })
        .expect(401);
      expect(wrong.body).toEqual({
        error: { code: 'INVALID_CREDENTIALS', message: 'E-mail ou senha incorretos.' },
      });
      expect(unknown.body).toEqual(wrong.body);
      expect(setCookies(wrong)).toEqual([]);
    });
  });

  describe('access token e sessão', () => {
    it('rotas protegidas exigem token válido e não adulterado', async () => {
      const user = await registerUser(app);
      await request(server()).get('/api/v1/users/me').expect(401);
      await authed(app, `${user.accessToken}x`).get('/api/v1/users/me').expect(401);

      const forgedPayload = Buffer.from('{"sub":"x","wid":"y","sid":"z"}').toString('base64url');
      const [header, , signature] = user.accessToken.split('.');
      const forged = `${header}.${forgedPayload}.${signature}`;
      const response = await authed(app, forged).get('/api/v1/users/me').expect(401);
      expect(response.body).toEqual({
        error: { code: 'SESSION_INVALID', message: 'Sua sessão expirou. Entre novamente.' },
      });
    });

    it('renovação gira o refresh token e exige a proteção anti-CSRF', async () => {
      const user = await registerUser(app);
      await request(server()).post('/api/v1/auth/refresh').set('Cookie', user.cookie).expect(403);
      await request(server())
        .post('/api/v1/auth/refresh')
        .set('Cookie', user.cookie)
        .set('X-Opelaris-Client', 'web')
        .set('Origin', 'https://site-malicioso.example')
        .expect(403);

      const response = await refresh(app, user.cookie).expect(200);
      const next = refreshCookieFrom(response);
      expect(next).toMatch(/^opelaris_refresh=/);
      expect(next).not.toBe(user.cookie);
      const { accessToken } = response.body as AuthResponse;
      await authed(app, accessToken).get('/api/v1/users/me').expect(200);
    });

    it('reutilizar um refresh token antigo revoga a sessão inteira (detecção de roubo)', async () => {
      const user = await registerUser(app);
      const rotated = refreshCookieFrom(await refresh(app, user.cookie).expect(200));

      // Dentro da janela de tolerância (requisições simultâneas): recusa sem revogar.
      await refresh(app, user.cookie).expect(401);
      const current = refreshCookieFrom(await refresh(app, rotated).expect(200));

      // Fora da janela: o token antigo é tratado como roubado.
      await db.query(
        `UPDATE sessions SET rotated_at = now() - interval '1 minute'
          WHERE rotated_at IS NOT NULL AND user_id = $1`,
        [user.user.id],
      );
      const reuse = await refresh(app, user.cookie).expect(401);
      expect(setCookies(reuse)[0]).toMatch(/^opelaris_refresh=;/);
      await refresh(app, current).expect(401);
      await authed(app, user.accessToken).get('/api/v1/users/me').expect(401);
    });

    it('sessão sem "manter conectado" vale por 12 horas', async () => {
      const user = await registerUser(app);
      const [row] = (await db.query(
        'SELECT extract(epoch FROM expires_at - created_at)::int AS seconds FROM sessions WHERE user_id = $1',
        [user.user.id],
      )) as { seconds: number }[];
      expect(row?.seconds).toBeGreaterThanOrEqual(12 * 3600 - 2);
      expect(row?.seconds).toBeLessThanOrEqual(12 * 3600);
    });

    it('logout encerra a sessão imediatamente', async () => {
      const user = await registerUser(app);
      const response = await request(server())
        .post('/api/v1/auth/logout')
        .set('Cookie', user.cookie)
        .set('X-Opelaris-Client', 'web')
        .expect(204);
      expect(setCookies(response)[0]).toMatch(/^opelaris_refresh=;/);
      await authed(app, user.accessToken).get('/api/v1/users/me').expect(401);
      await refresh(app, user.cookie).expect(401);
    });
  });

  describe('confirmação de e-mail', () => {
    it('confirma com o token e recusa reutilização', async () => {
      const user = await registerUser(app);
      const { token } = lastMailTo(app, user.email);
      await request(server()).post('/api/v1/auth/verify-email').send({ token }).expect(204);
      const me = await authed(app, user.accessToken).get('/api/v1/users/me').expect(200);
      expect((me.body as UserProfile).emailVerified).toBe(true);

      const again = await request(server())
        .post('/api/v1/auth/verify-email')
        .send({ token })
        .expect(422);
      expect(errorCode(again)).toBe('INVALID_LINK');
    });

    it('reenvio invalida o link anterior', async () => {
      const user = await registerUser(app);
      const first = lastMailTo(app, user.email).token;
      await authed(app, user.accessToken).post('/api/v1/auth/verify-email/resend').expect(204);
      const second = lastMailTo(app, user.email).token;
      expect(second).not.toBe(first);
      await request(server()).post('/api/v1/auth/verify-email').send({ token: first }).expect(422);
      await request(server()).post('/api/v1/auth/verify-email').send({ token: second }).expect(204);
    });
  });

  describe('recuperação de senha (RN029, CT004)', () => {
    it('não revela se o e-mail existe', async () => {
      const mail = app.get(MailService);
      const before = mail.sent.length;
      await request(server())
        .post('/api/v1/auth/forgot-password')
        .send({ email: uniqueEmail('ninguem') })
        .expect(204);
      expect(mail.sent.length).toBe(before);
    });

    it('redefine a senha com token de uso único e encerra todas as sessões', async () => {
      const user = await registerUser(app);
      await request(server())
        .post('/api/v1/auth/forgot-password')
        .send({ email: user.email })
        .expect(204);
      const { mail, token } = lastMailTo(app, user.email);
      expect(mail?.text).toContain('/redefinir-senha#token=');

      await request(server())
        .post('/api/v1/auth/reset-password')
        .send({ token, password: 'nova senha segura' })
        .expect(204);
      await authed(app, user.accessToken).get('/api/v1/users/me').expect(401);
      await request(server())
        .post('/api/v1/auth/login')
        .send({ email: user.email, password: PASSWORD })
        .expect(401);
      await login(app, user.email, 'nova senha segura');

      const reuse = await request(server())
        .post('/api/v1/auth/reset-password')
        .send({ token, password: 'outra senha qualquer' })
        .expect(422);
      expect(errorCode(reuse)).toBe('INVALID_LINK');
    });

    it('o link expira em 30 minutos', async () => {
      const user = await registerUser(app);
      await request(server())
        .post('/api/v1/auth/forgot-password')
        .send({ email: user.email })
        .expect(204);
      const { token } = lastMailTo(app, user.email);
      const [row] = (await db.query(
        `SELECT extract(epoch FROM expires_at - created_at)::int AS seconds
           FROM user_tokens WHERE user_id = $1 AND purpose = 'reset_password'`,
        [user.user.id],
      )) as { seconds: number }[];
      expect(row?.seconds).toBe(1800);

      await db.query(
        `UPDATE user_tokens SET expires_at = now() - interval '1 second' WHERE user_id = $1`,
        [user.user.id],
      );
      await request(server())
        .post('/api/v1/auth/reset-password')
        .send({ token, password: 'nova senha segura' })
        .expect(422);
    });
  });

  it('o CORS libera o cabeçalho anti-CSRF e credenciais só para a origem do app', async () => {
    const preflight = await request(server())
      .options('/api/v1/auth/refresh')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'x-opelaris-client')
      .expect(204);
    expect(preflight.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(preflight.headers['access-control-allow-credentials']).toBe('true');
    expect(preflight.headers['access-control-allow-headers']).toMatch(/X-Opelaris-Client/i);

    const foreign = await request(server())
      .options('/api/v1/auth/refresh')
      .set('Origin', 'https://site-malicioso.example')
      .set('Access-Control-Request-Method', 'POST');
    expect(foreign.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('Limite de tentativas nas rotas de autenticação', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const previous = process.env.AUTH_RATE_LIMIT;
    process.env.AUTH_RATE_LIMIT = '3';
    try {
      app = await createTestApp();
    } finally {
      process.env.AUTH_RATE_LIMIT = previous;
    }
  });

  afterAll(async () => {
    await app.close();
  });

  it('bloqueia a 4ª tentativa de login no mesmo minuto, com mensagem em pt-BR', async () => {
    const attempt = () =>
      request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'alguem@exemplo.com', password: 'errada' });
    for (let i = 0; i < 3; i += 1) await attempt().expect(401);
    const blocked = await attempt().expect(429);
    expect(blocked.body).toEqual({
      error: {
        code: 'TOO_MANY_REQUESTS',
        message: 'Muitas tentativas em pouco tempo. Aguarde um momento e tente novamente.',
      },
    });
    // Rotas comuns não usam o limite estrito.
    await request(app.getHttpServer()).get('/api/v1/health').expect(200);
  });
});
