import AxeBuilder from '@axe-core/playwright';
import { test as publicTest, type Page } from '@playwright/test';
import { expect, test } from './support/fixtures';

const APP_ROUTES = [
  '/',
  '/movimentacoes',
  '/contas',
  '/categorias',
  '/cartoes',
  '/cartoes/recorrentes',
  '/pessoas',
  '/gastos',
  '/planejamento',
  '/configuracoes',
  '/design',
  '/rota-inexistente',
];
const PUBLIC_ROUTES = [
  '/entrar',
  '/cadastro',
  '/esqueci-senha',
  '/redefinir-senha',
  '/privacidade',
  '/termos',
];

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations).toEqual([]);
}

for (const colorScheme of ['light', 'dark'] as const) {
  const theme = colorScheme === 'light' ? 'claro' : 'escuro';

  test.describe(`Acessibilidade — tema ${theme}`, () => {
    for (const route of APP_ROUTES) {
      test(`sem violações WCAG A/AA em ${route}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
        await page.goto(route);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        if (route === '/') {
          await expect(
            page.getByRole('heading', { name: 'Comece pela sua primeira conta' }),
          ).toBeVisible();
        }
        if (route === '/configuracoes') {
          await expect(page.getByText('Este dispositivo', { exact: true })).toBeVisible();
        }
        await expectNoViolations(page);
      });
    }
  });

  publicTest.describe(`Acessibilidade das telas públicas — tema ${theme}`, () => {
    for (const route of PUBLIC_ROUTES) {
      publicTest(`sem violações WCAG A/AA em ${route}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
        await page.goto(route);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expectNoViolations(page);
      });
    }
  });
}
