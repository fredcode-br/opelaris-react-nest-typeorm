import { describe, expect, it } from 'vitest';
import { loadConfig } from './env.js';

const base = { DATABASE_URL: 'postgres://user:secret@localhost:5432/opelaris' };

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
    expect(loadConfig({ ...base, NODE_ENV: 'production' }).swaggerEnabled).toBe(false);
  });

  it('aceita múltiplas origens de CORS', () => {
    const config = loadConfig({ ...base, CORS_ORIGINS: 'https://a.com, https://b.com,' });
    expect(config.corsOrigins).toEqual(['https://a.com', 'https://b.com']);
  });

  it('falha sem expor o valor das variáveis', () => {
    const run = () => loadConfig({ DATABASE_URL: 'mysql://user:super-secret@host/db' });
    expect(run).toThrow(/DATABASE_URL/);
    expect(run).not.toThrow(/super-secret/);
  });

  it('exige DATABASE_URL', () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
  });
});
