import type { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';

const LONG_PARENT = 'Manutenção e melhorias da casa de praia da família';
const LONG_CHILD = 'Conserto do telhado e das calhas da varanda';
const LONG_ACCOUNT = 'Conta conjunta para as despesas da casa de praia da família';

const tooltip = (page: Page) => page.locator('[data-slot="tooltip-content"]');

async function createCategory(page: Page, name: string, parent?: string) {
  await page.getByRole('button', { name: 'Nova categoria' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Nome' }).fill(name);
  if (parent) {
    await dialog.getByRole('combobox', { name: 'Categoria superior' }).click();
    await page.getByRole('option', { name: parent, exact: true }).click();
  }
  await dialog.getByRole('button', { name: 'Criar categoria' }).click();
  await expect(dialog).toBeHidden();
}

test('texto cortado aparece completo ao parar o mouse (Q-45)', async ({ page, isMobile }) => {
  test.skip(isMobile, 'depende de mouse');

  await page.goto('/contas');
  await page
    .getByRole('button', { name: /Nova conta|Criar primeira conta/ })
    .first()
    .click();
  const account = page.getByRole('dialog', { name: 'Nova conta' });
  await account.getByRole('textbox', { name: 'Nome' }).fill(LONG_ACCOUNT);
  await account.getByLabel('Saldo inicial').fill('0');
  await account.getByRole('button', { name: 'Criar conta' }).click();
  await expect(account).toBeHidden();

  await page.goto('/categorias');
  await createCategory(page, LONG_PARENT);
  await createCategory(page, LONG_CHILD, LONG_PARENT);

  // Lista de categorias: com espaço, nada aparece; cortado, mostra o nome completo.
  const name = page.getByRole('main').getByText(LONG_PARENT, { exact: true });
  await name.hover();
  await page.waitForTimeout(600);
  await expect(tooltip(page)).toHaveCount(0);
  await page.setViewportSize({ width: 400, height: 800 });
  await page.mouse.move(0, 0);
  await name.hover();
  // Um segundo movimento, como o de uma pessoa: a rolagem até o item fecha a dica.
  await page.waitForTimeout(100);
  await name.hover({ position: { x: 20, y: 8 } });
  await expect(tooltip(page)).toContainText(LONG_PARENT);
  await page.mouse.move(0, 0);
  await expect(tooltip(page)).toHaveCount(0);

  // Formulário: a categoria escolhida aparece inteira, com a principal.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/movimentacoes');
  await page.getByRole('button', { name: 'Despesa', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Nova despesa' });
  const category = form.getByRole('combobox', { name: 'Categoria', exact: true });
  await category.click();
  await page.getByRole('combobox', { name: 'Buscar categoria' }).fill('telhado');
  const option = page.getByRole('option', { name: LONG_CHILD });
  await option.getByText(LONG_CHILD).hover();
  await expect(tooltip(page)).toContainText(LONG_CHILD);
  // A dica não atrapalha o clique na opção.
  await option.click();
  await expect(category).toContainText(LONG_CHILD);
  await page.mouse.move(0, 0);
  await category.hover();
  await expect(tooltip(page)).toContainText(`${LONG_PARENT} › ${LONG_CHILD}`);

  // Campo de seleção simples.
  const accountField = form.getByRole('combobox', { name: 'Conta', exact: true });
  await accountField.click();
  await page.getByRole('option', { name: LONG_ACCOUNT }).click();
  await page.mouse.move(0, 0);
  await accountField.hover();
  await expect(tooltip(page)).toContainText(LONG_ACCOUNT);

  // Esc fecha a dica; o formulário continua funcionando.
  await page.keyboard.press('Escape');
  await expect(tooltip(page)).toHaveCount(0);
});
