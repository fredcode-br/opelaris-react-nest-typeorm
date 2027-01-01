import type { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';

async function createAccount(page: Page, name: string, initial: string) {
  await page.goto('/contas');
  await page
    .getByRole('button', { name: /Nova conta|Criar primeira conta/ })
    .first()
    .click();
  const dialog = page.getByRole('dialog', { name: 'Nova conta' });
  await dialog.getByRole('textbox', { name: 'Nome' }).fill(name);
  await dialog.getByLabel('Saldo inicial').fill(initial);
  await dialog.getByRole('button', { name: 'Criar conta' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('link', { name: new RegExp(name) })).toBeVisible();
}

async function choose(
  page: Page,
  scope: ReturnType<Page['getByRole']>,
  label: string,
  option: string,
) {
  await scope.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

/** Linha da tabela (desktop) ou cartão da lista (celular) que contém o texto. */
const entry = (page: Page, text: string) =>
  page
    .getByRole('row')
    .or(page.getByRole('main').getByRole('listitem'))
    .filter({ hasText: text, visible: true });

const balanceOf = (page: Page, account: string) =>
  page
    .getByRole('main')
    .getByRole('listitem')
    .filter({ has: page.getByText(account, { exact: true }) })
    .locator('[data-money]');

test('contas, despesa com pagamento parcial, transferência e extrato (CT005, CT007, CT008)', async ({
  page,
}) => {
  await createAccount(page, 'Conta Corrente', '100000');
  await createAccount(page, 'Carteira', '0');
  await expect(page.getByText('R$ 1.000,00').first()).toBeVisible();

  // Despesa pendente.
  await page.goto('/movimentacoes');
  await page.getByRole('button', { name: 'Despesa', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Nova despesa' });
  await form.getByLabel('Valor').fill('30000');
  await form.getByRole('textbox', { name: 'Descrição' }).fill('Aluguel de dezembro');
  await choose(page, form, 'Categoria', 'Aluguel');
  await choose(page, form, 'Conta', 'Conta Corrente');
  await form.getByRole('button', { name: 'Salvar' }).click();
  await expect(form).toBeHidden();
  await expect(entry(page, 'Aluguel de dezembro')).toContainText('Pendente');

  // Pagamento parcial: só o valor pago sai do saldo; o restante fica pendente.
  await entry(page, 'Aluguel de dezembro').getByText('Aluguel de dezembro').click();
  const detail = page.getByRole('dialog', { name: 'Aluguel de dezembro' });
  await detail.getByRole('button', { name: 'Pagar' }).click();
  const settle = page.getByRole('dialog', { name: 'Registrar pagamento' });
  await settle.getByLabel('Valor').fill('10000');
  await settle.getByRole('button', { name: 'Confirmar' }).click();
  await expect(settle).toBeHidden();
  await expect(detail.getByText('Parcial')).toBeVisible();
  await expect(detail.getByRole('definition').filter({ hasText: 'R$ 200,00' })).toBeVisible();
  await expect(detail.getByText('Pagamento de R$ 100,00')).toBeVisible();
  await page.keyboard.press('Escape');

  // Transferência com tarifa: débito e crédito juntos; tarifa é despesa separada.
  await page.getByRole('button', { name: 'Transferência', exact: true }).click();
  const transfer = page.getByRole('dialog', { name: 'Nova transferência' });
  await choose(page, transfer, 'De (origem)', 'Conta Corrente');
  await choose(page, transfer, 'Para (destino)', 'Carteira');
  await transfer.getByLabel('Valor').fill('5000');
  await transfer.getByRole('switch', { name: 'Houve tarifa' }).click();
  await transfer.getByLabel('Valor da tarifa').fill('250');
  await transfer.getByRole('button', { name: 'Salvar' }).click();
  await expect(transfer).toBeHidden();
  await expect(entry(page, 'Tarifa: Transferência para Carteira')).toContainText('Pago');

  await page.goto('/contas');
  await expect(balanceOf(page, 'Conta Corrente')).toHaveText('R$ 847,50');
  await expect(balanceOf(page, 'Carteira')).toHaveText('R$ 50,00');

  // Extrato com saldo após cada movimentação.
  await page.getByRole('link', { name: /Conta Corrente/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Conta Corrente' })).toBeVisible();
  await expect(entry(page, 'Tarifa: Transferência')).toContainText('R$ 847,50');
  await expect(entry(page, 'Transferência para Carteira').last()).toContainText('R$ 850,00');
  await expect(entry(page, 'Aluguel de dezembro')).toContainText('R$ 900,00');
});

test('categoria: cria subcategoria e rejeita nome duplicado (CT006)', async ({ page }) => {
  await page.goto('/categorias');
  await page.getByRole('button', { name: 'Ações da categoria Casa e Moradia' }).click();
  await page.getByRole('menuitem', { name: 'Nova subcategoria' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nova categoria' });
  await dialog.getByRole('textbox', { name: 'Nome' }).fill('Aluguel');
  await dialog.getByRole('button', { name: 'Criar categoria' }).click();
  await expect(dialog.getByText('Já existe uma categoria com este nome.')).toBeVisible();
  await dialog.getByRole('textbox', { name: 'Nome' }).fill('Gás encanado');
  await dialog.getByRole('button', { name: 'Criar categoria' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Gás encanado', { exact: true })).toBeVisible();
});

test('duplicar lançamento abre um novo, editável e já preenchido (RF035)', async ({ page }) => {
  await createAccount(page, 'Conta Corrente', '50000');
  await page.goto('/movimentacoes');
  await page.getByRole('button', { name: 'Receita', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Nova receita' });
  await form.getByLabel('Valor').fill('120000');
  await form.getByRole('textbox', { name: 'Descrição' }).fill('Projeto de consultoria');
  await choose(page, form, 'Categoria', 'Freelancer');
  await choose(page, form, 'Conta', 'Conta Corrente');
  await form.getByRole('button', { name: 'Salvar' }).click();
  await expect(form).toBeHidden();

  await entry(page, 'Projeto de consultoria').getByText('Projeto de consultoria').click();
  await page
    .getByRole('dialog', { name: 'Projeto de consultoria' })
    .getByRole('button', { name: 'Duplicar' })
    .click();
  const copy = page.getByRole('dialog', { name: 'Nova receita' });
  await expect(copy.getByRole('textbox', { name: 'Descrição' })).toHaveValue(
    'Projeto de consultoria',
  );
  await expect(copy.getByLabel('Valor')).toHaveValue(/R\$\s1\.200,00/);
  await copy.getByRole('textbox', { name: 'Descrição' }).fill('Projeto de consultoria — parte 2');
  await copy.getByRole('button', { name: 'Salvar' }).click();
  await expect(copy).toBeHidden();
  await expect(entry(page, 'Projeto de consultoria — parte 2')).toContainText('Pendente');
  await expect(entry(page, 'Projeto de consultoria')).toHaveCount(2);
});
