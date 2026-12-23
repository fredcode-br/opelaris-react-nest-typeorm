import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

const WEB_PORT = 5180;
const API_PORT = 3100;
const WEB_URL = `http://localhost:${WEB_PORT}`;
const WEB_DIST = 'node_modules/.e2e-dist';
const isCI = Boolean(process.env.CI);

// A API dos testes usa SEMPRE o banco de testes (nome terminado em "_test").
const rootEnv = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
const testDatabaseUrl = process.env.DATABASE_URL_TEST;
if (!testDatabaseUrl || !new URL(testDatabaseUrl).pathname.endsWith('_test')) {
  throw new Error(
    'Defina DATABASE_URL_TEST (banco terminado em "_test") para rodar os testes E2E.',
  );
}

/** Caixa de saída dos e-mails da API de teste (lida pelos testes para seguir links). */
export const E2E_OUTBOX_DIR = join(tmpdir(), 'opelaris-e2e-outbox');
process.env.E2E_OUTBOX_DIR = E2E_OUTBOX_DIR;

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/support/warm-up.ts',
  fullyParallel: true,
  // Mais que isso satura um notebook com API, banco e navegadores na mesma máquina.
  workers: isCI ? undefined : 3,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: WEB_URL,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    {
      // API compilada + migrations no banco de testes, com e-mails gravados em arquivo.
      command: 'pnpm build && node dist/database/migrate.js up && node dist/main.js',
      cwd: '../api',
      url: `http://localhost:${API_PORT}/api/v1/health`,
      reuseExistingServer: !isCI,
      timeout: 120_000,
      env: {
        NODE_ENV: 'test',
        API_PORT: String(API_PORT),
        DATABASE_URL: testDatabaseUrl,
        LOG_LEVEL: 'warn',
        CORS_ORIGINS: WEB_URL,
        APP_URL: WEB_URL,
        JWT_ACCESS_SECRET:
          process.env.JWT_ACCESS_SECRET ?? 'e2e-only-secret-with-at-least-32-characters',
        COOKIE_SECURE: 'false',
        MAIL_TRANSPORT: 'file',
        MAIL_OUTBOX_DIR: E2E_OUTBOX_DIR,
        STORAGE_DIR: join(tmpdir(), 'opelaris-e2e-uploads'),
        // Cada teste cria a própria conta; os limites reais têm testes de integração.
        RATE_LIMIT: '100000',
        AUTH_RATE_LIMIT: '100000',
      },
    },
    {
      // Web compilada, como em produção: o Vite de desenvolvimento serve ~390 módulos por página
      // e, com vários navegadores em paralelo, saturava a máquina e esgotava os tempos de espera.
      // O modo `e2e` só mantém a galeria /design. Porta própria: não conflita com o `pnpm dev`.
      command: `pnpm exec vite build --mode e2e --outDir ${WEB_DIST} --emptyOutDir --logLevel warn && pnpm exec vite preview --outDir ${WEB_DIST} --port ${WEB_PORT} --strictPort`,
      url: WEB_URL,
      reuseExistingServer: !isCI,
      timeout: 60_000,
      env: { VITE_API_PROXY_TARGET: `http://localhost:${API_PORT}` },
    },
  ],
});
