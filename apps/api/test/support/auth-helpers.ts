import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { AuthResponse } from '@opelaris/shared';
import request from 'supertest';
import { MailService } from '../../src/modules/mail/mail.service.js';

export const PASSWORD = 'senha forte de teste';
export const WEB_ORIGIN = 'http://localhost:5173';

export interface TestUser {
  email: string;
  password: string;
  accessToken: string;
  /** Cabeçalho Cookie pronto para reenviar (refresh token). */
  cookie: string;
  user: AuthResponse['user'];
}

export function uniqueEmail(prefix = 'usuario'): string {
  return `${prefix}-${randomUUID().slice(0, 8)}@exemplo.com`;
}

export function setCookies(response: request.Response): string[] {
  return (response.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
}

/** Extrai "opelaris_refresh=..." do Set-Cookie (string vazia se ausente). */
export function refreshCookieFrom(response: request.Response): string {
  const cookie = setCookies(response).find((value) => value.startsWith('opelaris_refresh='));
  return cookie?.split(';')[0] ?? '';
}

export async function registerUser(
  app: NestExpressApplication,
  overrides: Partial<{ email: string; rememberMe: boolean; fullName: string }> = {},
): Promise<TestUser> {
  const email = overrides.email ?? uniqueEmail();
  const response = await request(app.getHttpServer())
    .post('/api/v1/auth/register')
    .send({
      fullName: overrides.fullName ?? 'Pessoa de Teste',
      email,
      phone: '(11) 98765-4321',
      password: PASSWORD,
      acceptTerms: true,
      rememberMe: overrides.rememberMe ?? false,
    })
    .expect(201);
  const body = response.body as AuthResponse;
  return {
    email,
    password: PASSWORD,
    accessToken: body.accessToken,
    cookie: refreshCookieFrom(response),
    user: body.user,
  };
}

export async function login(app: NestExpressApplication, email: string, password = PASSWORD) {
  const response = await request(app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('User-Agent', 'Mozilla/5.0 (Linux; Android 15) Chrome/140.0 Mobile')
    .send({ email, password })
    .expect(200);
  return {
    accessToken: (response.body as AuthResponse).accessToken,
    cookie: refreshCookieFrom(response),
  };
}

export function refresh(app: NestExpressApplication, cookie: string) {
  return request(app.getHttpServer())
    .post('/api/v1/auth/refresh')
    .set('Cookie', cookie)
    .set('X-Opelaris-Client', 'web')
    .set('Origin', WEB_ORIGIN);
}

export function authed(app: NestExpressApplication, accessToken: string) {
  const server = app.getHttpServer();
  const auth = { Authorization: `Bearer ${accessToken}` };
  return {
    get: (url: string) => request(server).get(url).set(auth),
    post: (url: string) => request(server).post(url).set(auth),
    patch: (url: string) => request(server).patch(url).set(auth),
    put: (url: string) => request(server).put(url).set(auth),
    delete: (url: string) => request(server).delete(url).set(auth),
  };
}

/** Último e-mail enviado ao destinatário (transporte "memory") e o token do link. */
export function lastMailTo(app: NestExpressApplication, to: string) {
  const mail = app
    .get(MailService)
    .sent.filter((message) => message.to === to)
    .at(-1);
  const token = mail?.text.match(/#token=([\w-]{43})/)?.[1];
  return { mail, token };
}

export async function count(
  app: NestExpressApplication,
  sql: string,
  params: unknown[],
): Promise<number> {
  const { DataSource } = await import('typeorm');
  const rows = (await app.get(DataSource).query(sql, params)) as { n: number }[];
  return rows[0]?.n ?? 0;
}

export function errorCode(response: request.Response): string | undefined {
  return (response.body as { error?: { code?: string } }).error?.code;
}
