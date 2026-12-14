import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Fundação da aplicação web', () => {
  test('carrega a página inicial com a identidade do produto', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Opelaris/);
    await expect(page.getByRole('heading', { level: 1, name: 'Opelaris' })).toBeVisible();
    await expect(page.getByText('Seu norte financeiro.')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Status do sistema' })).toBeVisible();
  });

  test('não tem rolagem horizontal a partir de 360 px (RNF001)', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('não tem violações de acessibilidade WCAG A/AA detectáveis', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('status')).not.toHaveText('Verificando a conexão…');
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations).toEqual([]);
  });

  test('mostra página amigável para endereços inexistentes', async ({ page }) => {
    await page.goto('/endereco-que-nao-existe');
    await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
    await page.getByRole('link', { name: 'Voltar ao início' }).click();
    await expect(page).toHaveURL('/');
  });
});
