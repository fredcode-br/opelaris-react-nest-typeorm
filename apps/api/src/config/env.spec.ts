import { describe, expect, it } from 'vitest';
import { loadConfig } from './env.js';

const base = {
  DATABASE_URL: 'postgres://user:secret@localhost:5432/opelaris',
  JWT_ACCESS_SECRET: 'x'.repeat(32),
};

describe('loadConfig', () => {
  it('aplica valores padrão seguros', () => {
    const config = loadConfig(base);
    expect(config).toMatchObject({
      nodeEnv: 'development',
      port: 3000,
      databaseSsl: false,
      corsOrigins: ['http://localhost:5173'],
      logLevel: 'info',
      swaggerEnabled: true,
    });
  });

  it('desativa o Swagger em produção por padrão', () => {
    expect(
      loadConfig({
        ...base,
        NODE_ENV: 'production',
        MAIL_TRANSPORT: 'smtp',
        SMTP_URL: 'smtp://h:587',
      }).swaggerEnabled,
    ).toBe(false);
  });

  it('aceita múltiplas origens de CORS', () => {
    const config = loadConfig({ ...base, CORS_ORIGINS: 'https://a.com, https://b.com,' });
    expect(config.corsOrigins).toEqual(['https://a.com', 'https://b.com']);
  });

  it('falha sem expor o valor das variáveis', () => {
    const run = () => loadConfig({ ...base, DATABASE_URL: 'mysql://user:super-secret@host/db' });
    expect(run).toThrow(/DATABASE_URL/);
    expect(run).not.toThrow(/super-secret/);
  });

  it('exige DATABASE_URL e JWT_ACCESS_SECRET', () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
    expect(() => loadConfig({ DATABASE_URL: base.DATABASE_URL })).toThrow(/JWT_ACCESS_SECRET/);
    expect(() => loadConfig({ ...base, JWT_ACCESS_SECRET: 'curto' })).toThrow(/JWT_ACCESS_SECRET/);
  });

  it('usa cookies seguros só em produção, por padrão', () => {
    expect(loadConfig(base).auth.cookieSecure).toBe(false);
    expect(
      loadConfig({
        ...base,
        NODE_ENV: 'production',
        MAIL_TRANSPORT: 'smtp',
        SMTP_URL: 'smtp://h:587',
      }).auth.cookieSecure,
    ).toBe(true);
  });

  it('em produção exige transporte de e-mail explícito e segredo próprio', () => {
    expect(() => loadConfig({ ...base, NODE_ENV: 'production' })).toThrow(/MAIL_TRANSPORT/);
    expect(() =>
      loadConfig({
        ...base,
        NODE_ENV: 'production',
        MAIL_TRANSPORT: 'smtp',
        SMTP_URL: 'smtp://h:587',
        JWT_ACCESS_SECRET: 'troque-este-segredo-de-desenvolvimento-por-um-aleatorio',
      }),
    ).toThrow(/JWT_ACCESS_SECRET/);
  });

  it('em produção aceita Resend ou envio desligado de forma explícita', () => {
    const production = { ...base, NODE_ENV: 'production' };
    expect(loadConfig({ ...production, MAIL_TRANSPORT: 'none' }).mail.transport).toBe('none');
    expect(
      loadConfig({ ...production, MAIL_TRANSPORT: 'resend', RESEND_API_KEY: 'k' }).mail.transport,
    ).toBe('resend');
    expect(() => loadConfig({ ...production, MAIL_TRANSPORT: 'resend' })).toThrow(/RESEND_API_KEY/);
  });

  it('exige SMTP_URL quando o transporte é smtp', () => {
    expect(() => loadConfig({ ...base, MAIL_TRANSPORT: 'smtp' })).toThrow(/SMTP_URL/);
  });
});
