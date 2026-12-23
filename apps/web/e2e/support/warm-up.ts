import { chromium, type FullConfig } from '@playwright/test';

/**
 * Usa a API e a web uma vez antes dos testes. Logo após subir, a primeira chamada de cada serviço
 * é várias vezes mais lenta; somada a vários navegadores em paralelo, passava dos tempos de espera.
 */
export default async function warmUp(config: FullConfig) {
  const baseURL = config.projects[0]?.use.baseURL;
  if (!baseURL) throw new Error('baseURL ausente na configuração do Playwright');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ baseURL });
    await page.goto('/entrar');
    // A demonstração passa por quase todos os serviços financeiros e pelo painel.
    await page.getByRole('button', { name: 'Explorar demonstração' }).click();
    await page.getByRole('region', { name: 'Demonstração' }).waitFor();
    await page.getByRole('button', { name: 'Sair da demonstração' }).click();
    await page.getByRole('button', { name: 'Sair e apagar' }).click();
    await page.waitForURL('**/entrar');
  } finally {
    await browser.close();
  }
}
