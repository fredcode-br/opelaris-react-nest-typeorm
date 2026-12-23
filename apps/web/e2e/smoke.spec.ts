import { expect, test } from './support/fixtures';

test.describe('Aplicação web', () => {
  test('carrega o início com a identidade do produto', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('Início — Opelaris');
    await expect(page.getByRole('heading', { level: 1, name: 'Início' })).toBeVisible();
    await expect(page.getByText('Seu norte financeiro.')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Comece pela sua primeira conta' }),
    ).toBeVisible();
  });

  test('mostra página amigável para endereços inexistentes', async ({ page }) => {
    await page.goto('/endereco-que-nao-existe');
    await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
    await page.getByRole('link', { name: 'Voltar ao início' }).click();
    await expect(page).toHaveURL('/');
  });
});
