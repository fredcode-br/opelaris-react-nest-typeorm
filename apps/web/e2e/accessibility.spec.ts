import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const ROUTES = ['/', '/movimentacoes', '/configuracoes', '/design', '/rota-inexistente'];

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`Acessibilidade — tema ${colorScheme === 'light' ? 'claro' : 'escuro'}`, () => {
    for (const route of ROUTES) {
      test(`sem violações WCAG A/AA em ${route}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
        await page.goto(route);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        if (route === '/') {
          await expect(page.getByRole('status').first()).not.toHaveText('Verificando a conexão…');
        }
        const results = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();
        expect(results.violations).toEqual([]);
      });
    }
  });
}
