import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT_ENV_FILE = fileURLToPath(new URL('../../../../.env', import.meta.url));

/**
 * Prepara as variáveis para os testes de integração usando SEMPRE o banco de testes.
 * Recusa qualquer banco cujo nome não termine em "_test", para nunca apagar dados reais.
 */
export function applyTestEnv(): string {
  if (existsSync(ROOT_ENV_FILE)) process.loadEnvFile(ROOT_ENV_FILE);

  const testUrl = process.env.DATABASE_URL_TEST;
  if (!testUrl) {
    throw new Error(
      'Defina DATABASE_URL_TEST (veja .env.example) para rodar os testes de integração.',
    );
  }
  const databaseName = new URL(testUrl).pathname.replace(/^\//, '');
  if (!databaseName.endsWith('_test')) {
    throw new Error('DATABASE_URL_TEST deve apontar para um banco cujo nome termina em "_test".');
  }

  process.env.DATABASE_URL = testUrl;
  process.env.NODE_ENV = 'test';
  process.env.LOG_LEVEL = 'silent';
  process.env.SWAGGER_ENABLED = 'true';
  process.env.CORS_ORIGINS = 'http://localhost:5173';
  return testUrl;
}
