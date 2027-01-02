import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';

const category = (page: Page) =>
  page.getByRole('dialog').getByRole('combobox', { name: 'Categoria', exact: true });

/** Procura uma categoria que não existe e abre o cadastro por ali. */
async function openCreate(page: Page, search: string) {
  await category(page).click();
  await page.getByRole('combobox', { name: 'Buscar categoria' }).fill(search);
  await expect(page.getByText('Nenhuma categoria encontrada.')).toBeVisible();
  await page.getByRole('button', { name: 'Nova categoria ou subcategoria' }).click();
}

test('lançamento: cadastra categoria e subcategoria sem perder o que foi digitado (Q-44)', async ({
  page,
}) => {
  await page.goto('/contas');
  await page
    .getByRole('button', { name: /Nova conta|Criar primeira conta/ })
    .first()
    .click();
  const account = page.getByRole('dialog', { name: 'Nova conta' });
  await account.getByRole('textbox', { name: 'Nome' }).fill('Conta do dia a dia');
  await account.getByLabel('Saldo inicial').fill('0');
  await account.getByRole('button', { name: 'Criar conta' }).click();
  await expect(account).toBeHidden();

  await page.goto('/movimentacoes');
  await page.getByRole('button', { name: 'Despesa', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Nova despesa' });
  await form.getByRole('textbox', { name: 'Descrição' }).fill('Aula de violão');
  await openCreate(page, 'Música');

  const create = page.getByRole('dialog', { name: 'Nova categoria de despesa' });
  await expect(create.getByRole('textbox', { name: 'Nome' })).toHaveValue('Música');
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(results.violations).toEqual([]);

  // Cancelar volta ao lançamento, sem criar nada.
  await create.getByRole('button', { name: 'Cancelar' }).click();
  await expect(create).toBeHidden();
  await expect(category(page)).toContainText('Escolha a categoria');

  await openCreate(page, 'Música');
  await create.getByRole('button', { name: 'Criar categoria' }).click();
  await expect(create).toBeHidden();
  await expect(category(page)).toContainText('Música');

  // Subcategoria da que acabou de ser criada; o Enter envia só o modal, não o lançamento.
  await openCreate(page, 'Violão');
  await create.getByRole('combobox', { name: 'Categoria superior' }).click();
  await page.getByRole('option', { name: 'Música', exact: true }).click();
  await create.getByRole('textbox', { name: 'Nome' }).press('Enter');
  await expect(create).toBeHidden();
  await expect(category(page)).toContainText('Música › Violão');
  await expect(form.getByRole('textbox', { name: 'Descrição' })).toHaveValue('Aula de violão');
  await expect(form.getByText('Informe o valor.')).toHaveCount(0);
  await expect(form.locator('[aria-invalid="true"]')).toHaveCount(0);

  await form.getByLabel('Valor').fill('12000');
  await form.getByRole('combobox', { name: 'Conta' }).click();
  await page.getByRole('option', { name: 'Conta do dia a dia' }).click();
  await form.getByRole('button', { name: 'Salvar' }).click();
  await expect(form).toBeHidden();
  await expect(page.getByText('Aula de violão').filter({ visible: true }).first()).toBeVisible();
});

test('receita e compra no cartão: a categoria nova é do tipo do lançamento (Q-44)', async ({
  page,
}) => {
  await page.goto('/movimentacoes');
  await page.getByRole('button', { name: 'Receita', exact: true }).click();
  await openCreate(page, 'Cachê');
  const income = page.getByRole('dialog', { name: 'Nova categoria de receita' });
  await income.getByRole('button', { name: 'Criar categoria' }).click();
  await expect(income).toBeHidden();
  await expect(category(page)).toContainText('Cachê');

  await page.goto('/cartoes');
  await page.getByRole('button', { name: 'Cadastrar primeiro cartão' }).click();
  const card = page.getByRole('dialog', { name: 'Novo cartão' });
  await card.getByRole('textbox', { name: 'Nome' }).fill('Cartão Roxo');
  await card.getByLabel('Limite').fill('1000000');
  await card.getByLabel('Dia de fechamento').fill('10');
  await card.getByLabel('Dia de vencimento').fill('17');
  await card.getByRole('button', { name: 'Cadastrar' }).click();
  await expect(card).toBeHidden();
  await page.getByRole('button', { name: 'Nova compra' }).first().click();
  // A de receita não aparece numa compra, que é despesa.
  await openCreate(page, 'Cachê');
  const expense = page.getByRole('dialog', { name: 'Nova categoria de despesa' });
  await expense.getByRole('textbox', { name: 'Nome' }).fill('Instrumentos');
  await expense.getByRole('button', { name: 'Criar categoria' }).click();
  await expect(expense).toBeHidden();
  await expect(category(page)).toContainText('Instrumentos');
});
