import { expect, test } from './support/fixtures';

/** Áreas já entregues (Etapa 5). */
const READY = [
  { name: 'Movimentações', url: '/movimentacoes' },
  { name: 'Contas', url: '/contas' },
  { name: 'Categorias', url: '/categorias' },
];

/** Áreas das próximas etapas: página honesta com a etapa de entrega. */
const AREAS = [
  { name: 'Cartões', url: '/cartoes', stage: 6 },
  { name: 'Gastos por categoria', url: '/gastos', stage: 7 },
  { name: 'Planejamento', url: '/planejamento', stage: 7 },
];

test.describe('Navegação', () => {
  test('desktop: barra lateral leva a cada área e indica a etapa de entrega', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Barra lateral é exclusiva do desktop.');
    await page.goto('/');
    const sidebar = page.getByRole('complementary');

    for (const area of READY) {
      await sidebar.getByRole('link', { name: area.name }).click();
      await expect(page).toHaveURL(area.url);
      await expect(page.getByRole('heading', { level: 1, name: area.name })).toBeVisible();
      await expect(page).toHaveTitle(`${area.name} — Opelaris`);
    }
    for (const area of AREAS) {
      await sidebar.getByRole('link', { name: area.name }).click();
      await expect(page).toHaveURL(area.url);
      await expect(page.getByRole('heading', { level: 1, name: area.name })).toBeVisible();
      await expect(page.getByText(`Esta área será entregue na Etapa ${area.stage}`)).toBeVisible();
      await expect(page).toHaveTitle(`${area.name} — Opelaris`);
    }
  });

  test('desktop: recolher o menu lateral persiste após recarregar', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Barra lateral é exclusiva do desktop.');
    await page.goto('/');
    await page.getByRole('button', { name: 'Recolher menu lateral' }).click();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Expandir menu lateral' })).toBeVisible();
  });

  test('celular: navegação inferior e menu "Mais"', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Navegação inferior é exclusiva do celular.');
    await page.goto('/');
    await expect(page.getByRole('complementary')).toBeHidden();

    const bottomNav = page.getByRole('navigation', { name: 'Principal' });
    await bottomNav.getByRole('link', { name: 'Planejamento' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Planejamento' })).toBeVisible();

    await bottomNav.getByRole('button', { name: 'Mais' }).click();
    await page
      .getByRole('dialog', { name: 'Mais opções' })
      .getByRole('link', { name: 'Cartões' })
      .click();
    await expect(page).toHaveURL('/cartoes');
    await expect(page.getByRole('dialog')).toBeHidden();
  });

  test('lançamento rápido abre de qualquer tela', async ({ page }) => {
    await page.goto('/contas');
    await page.getByRole('button', { name: 'Novo lançamento' }).click();
    const dialog = page.getByRole('dialog', { name: 'Novo lançamento' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Em breve')).toHaveCount(1);
    await dialog.getByRole('button', { name: /Receita/ }).click();
    await expect(page.getByRole('dialog', { name: 'Nova receita' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
  });

  test('teclado: o primeiro Tab revela o link para pular ao conteúdo', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Teste de teclado físico.');
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Pular para o conteúdo' });
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('main')).toBeFocused();
  });

  test('não tem rolagem horizontal a partir de 360 px (RNF001)', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    for (const url of [
      '/',
      '/movimentacoes',
      '/contas',
      '/categorias',
      '/configuracoes',
      '/design',
    ]) {
      await page.goto(url);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, url).toBeLessThanOrEqual(0);
    }
  });
});

test.describe('Tema', () => {
  test('escolha em Configurações persiste e não pisca ao recarregar', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/configuracoes');
    await page.getByRole('radio', { name: 'Escuro' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);

    // O script inline aplica o tema antes do React: a classe já está no primeiro HTML pintado.
    await page.reload({ waitUntil: 'commit' });
    await page.waitForSelector('html');
    await expect(page.locator('html')).toHaveClass(/dark/);
    await expect(page.getByRole('radio', { name: 'Escuro' })).toBeChecked();
  });

  test('automático acompanha o sistema', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.locator('html')).not.toHaveClass(/dark/);
  });
});
