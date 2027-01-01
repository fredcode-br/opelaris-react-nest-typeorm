import { expect, type Page, test } from '@playwright/test';

/** Telas do app conferidas com os dados da demonstração (nomes e valores realistas). */
const ROUTES = [
  '/',
  '/movimentacoes',
  '/contas',
  '/cartoes',
  '/recorrentes',
  '/categorias',
  '/pessoas',
  '/gastos',
  '/planejamento',
  '/configuracoes',
];
/** Celular pequeno, celular comum, tablet em pé e tablet deitado. */
const WIDTHS = [360, 390, 768, 1024];

const horizontalOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function startDemo(page: Page) {
  await page.goto('/entrar');
  await page.getByRole('button', { name: 'Explorar demonstração' }).click();
  await expect(page.getByRole('region', { name: 'Demonstração' })).toBeVisible();
}

async function expectNoOverflow(page: Page, route: string) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 800 });
    // Os gráficos se ajustam logo após o redimensionamento: espera assentar.
    await expect
      .poll(() => horizontalOverflow(page), { message: `${route} a ${width}px` })
      .toBeLessThanOrEqual(0);
  }
}

test('nenhuma tela rola na horizontal, do celular ao tablet (RNF001)', async ({ page }) => {
  test.slow();
  await startDemo(page);
  for (const route of ROUTES) {
    await page.goto(route);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
    await expectNoOverflow(page, route);
  }

  // Detalhes: extrato de uma conta e página de um cartão.
  await page.goto('/contas');
  await page.locator('main a[href^="/contas/"]').first().click();
  await expect(page.getByText('Saldo no início do período')).toBeVisible();
  await expectNoOverflow(page, 'extrato');

  // A poupança da demonstração tem cofrinhos.
  await page.goto('/contas');
  await page
    .locator('main')
    .getByRole('link', { name: /Poupança/ })
    .first()
    .click();
  await expect(page.getByRole('button', { name: 'Guardar em Viagem de férias' })).toBeVisible();
  await expectNoOverflow(page, 'cofrinhos');

  await page.goto('/cartoes');
  await page.locator('main').getByRole('link', { name: 'Cartão Roxo' }).first().click();
  await expect(page.getByRole('heading', { name: 'Faturas' })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expectNoOverflow(page, 'cartão');
});

test('planejamento mostra o nome da categoria inteiro no celular', async ({ page }) => {
  await startDemo(page);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/planejamento');
  const label = page.locator('main li').getByText('Veículos e Transporte', { exact: true });
  await expect(label).toBeVisible();
  expect(await label.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(
    0,
  );
});

test('diálogos e painéis cabem no celular deitado', async ({ page }) => {
  await startDemo(page);
  await page.setViewportSize({ width: 740, height: 360 });
  const expectFits = async () => {
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect
      .poll(async () => {
        const box = await dialog.boundingBox();
        return box !== null && box.y >= 0 && box.y + box.height <= 361;
      })
      .toBe(true);
  };

  await page.getByRole('button', { name: 'Novo lançamento' }).click();
  await expectFits();
  await page.keyboard.press('Escape');

  await page.goto('/planejamento');
  await page.getByRole('button', { name: 'Novo limite' }).click();
  await expectFits();
  // O botão de salvar é alcançável pela rolagem do próprio diálogo.
  const save = page.getByRole('dialog').getByRole('button', { name: 'Salvar' });
  await save.scrollIntoViewIfNeeded();
  await expect(save).toBeInViewport();
});

test('no celular, os filtros de movimentações abrem por um botão', async ({ page }) => {
  await startDemo(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/movimentacoes');
  const status = page.getByRole('combobox', { name: 'Situação' });
  await expect(page.getByLabel('Pesquisar lançamentos')).toBeVisible();
  await expect(status).toBeHidden();

  await page.getByRole('button', { name: 'Filtrar' }).click();
  await status.click();
  await page.getByRole('option', { name: 'Atrasadas' }).click();
  await expect(page.getByRole('button', { name: 'Filtros ativos' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Limpar filtros' })).toBeVisible();
});
