import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test as base, expect, type Page } from '@playwright/test';

export const E2E_PASSWORD = 'frase de teste e2e';

export interface E2EUser {
  fullName: string;
  email: string;
  password: string;
}

export function newUser(): E2EUser {
  return {
    fullName: 'Pessoa de Teste',
    email: `e2e-${randomUUID().slice(0, 12)}@exemplo.com`,
    password: E2E_PASSWORD,
  };
}

/** Cria a conta pela API (mesma origem do app): o cookie de sessão fica no navegador do teste. */
export async function registerViaApi(page: Page, user: E2EUser = newUser()): Promise<E2EUser> {
  const response = await page.request.post('/api/v1/auth/register', {
    data: { ...user, phone: '11987654321', acceptTerms: true },
  });
  expect(response.status(), await response.text()).toBe(201);
  return user;
}

function decodeQuotedPrintable(raw: string): string {
  return raw
    .replace(/=\r?\n/g, '')
    .replace(/=([0-9A-F]{2})/g, (_, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)));
}

/** Link do e-mail mais recente enviado ao destinatário (caixa de saída em arquivo da API de teste). */
export async function linkFromLastEmail(to: string, path: string): Promise<string> {
  const dir = process.env.E2E_OUTBOX_DIR;
  if (!dir) throw new Error('E2E_OUTBOX_DIR não definido.');
  let found: string | undefined;
  await expect
    .poll(async () => {
      const files = (await readdir(dir).catch(() => [])).sort().reverse();
      for (const file of files) {
        const content = decodeQuotedPrintable(await readFile(join(dir, file), 'utf8'));
        if (!content.includes(`To: ${to}`)) continue;
        found = new RegExp(`https?://[^/\\s]+(/${path}#token=[\\w-]{43})`).exec(content)?.[1];
        if (found) return true;
      }
      return false;
    })
    .toBe(true);
  return found ?? '';
}

/** Testes das telas do app: cada um começa com uma conta nova e conectada. */
export const test = base.extend<{ user: E2EUser }>({
  user: [
    async ({ page }, use) => {
      await use(await registerViaApi(page));
    },
    { auto: true },
  ],
});

export { expect };
