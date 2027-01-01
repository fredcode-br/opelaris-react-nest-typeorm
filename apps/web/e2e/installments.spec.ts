import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { addDays, installmentDate, todayInTimezone } from '@opelaris/shared';
import { expect, test } from './support/fixtures';

async function choose(page: Page, scope: Locator, label: string, option: string) {
  await scope.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
}

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .exclude('[data-sonner-toaster]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations).toEqual([]);
}

const br = (iso: string) => iso.split('-').reverse().join('/');

test('despesa parcelada a partir da parcela 3 de 6; receita pelo total (Q-35)', async ({
  page,
}) => {
  await page.goto('/contas');
  await page.getByRole('button', { name: 'Criar primeira conta' }).click();
  const account = page.getByRole('dialog', { name: 'Nova conta' });
  await account.getByRole('textbox', { name: 'Nome' }).fill('Conta Corrente');
  await account.getByRole('button', { name: 'Criar conta' }).click();
  await expect(account).toBeHidden();

  const due = installmentDate(`${todayInTimezone().slice(0, 7)}-10`, 1);
  await page.goto('/movimentacoes');
  const main = page.getByRole('main');
  await main.getByRole('button', { name: 'Despesa', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'Nova despesa', exact: true });
  await form.getByRole('switch', { name: 'Despesa parcelada' }).click();
  await expect(form.getByLabel('Data', { exact: true })).toHaveCount(0);
  await form.getByLabel('Valor da parcela').last().fill('10000');
  await form.getByRole('textbox', { name: 'Descrição' }).fill('Sofá');
  await choose(page, form, 'Conta', 'Conta Corrente');
  await choose(page, form, 'Categoria', 'Casa e Moradia (geral)');

  // Parcela atual maior que o total é recusada antes de enviar.
  await form.getByLabel('Parcela atual').fill('7');
  await form.getByLabel('Total de parcelas').fill('6');
  await form.getByRole('button', { name: 'Salvar' }).click();
  await expect(form.getByText('Não pode ser maior que o total de parcelas.')).toBeVisible();

  await form.getByLabel('Parcela atual').fill('3');
  await form.getByLabel('Vencimento da parcela 3').fill(due);
  await expect(form.getByText(/4 parcelas de/)).toContainText(
    `3/6 em ${br(due)} até 6/6 em ${br(installmentDate(due, 3))}`,
  );
  await expect(form.getByText(/As parcelas 1 e 2 não são lançadas/)).toBeVisible();
  await expect(form.getByRole('switch', { name: 'A parcela 3 já foi paga' })).toBeVisible();
  await expectAccessible(page);
  await form.getByRole('button', { name: 'Salvar' }).click();
  await expect(form).toBeHidden();

  // Aparece no mês do vencimento, com o número da parcela.
  await main.getByRole('button', { name: 'Próximo mês' }).click();
  await main.getByText('Sofá (3/6)').filter({ visible: true }).click();
  const detail = page.getByRole('dialog', { name: 'Sofá' });
  const launched = detail.getByRole('region', { name: 'Parcelas lançadas' });
  await expect(launched.getByRole('listitem')).toHaveCount(4);
  await expect(detail.getByText('3 de 6')).toBeVisible();
  await expectAccessible(page);

  await detail.getByRole('button', { name: 'Ver parcela 5' }).click();
  await expect(detail.getByText('5 de 6')).toBeVisible();
  await detail.getByRole('button', { name: 'Excluir esta e as próximas' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Excluir' }).click();
  await expect(detail).toBeHidden();
  await main.getByText('Sofá (3/6)').filter({ visible: true }).click();
  await expect(launched.getByRole('listitem')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(detail).toBeHidden();

  await main.getByRole('button', { name: 'Receita', exact: true }).click();
  const income = page.getByRole('dialog', { name: 'Nova receita', exact: true });
  await income.getByRole('switch', { name: 'Receita parcelada' }).click();
  await income.getByRole('radio', { name: 'Valor total' }).click();
  await income.getByRole('textbox', { name: 'Valor total' }).fill('10000');
  await income.getByRole('textbox', { name: 'Descrição' }).fill('Venda da bicicleta');
  await choose(page, income, 'Conta', 'Conta Corrente');
  await choose(page, income, 'Categoria', 'Salário');
  await income.getByLabel('Total de parcelas').fill('3');
  await income.getByLabel('Vencimento da parcela 1').fill(addDays(due, 1));
  await expect(income.getByText(/3 parcelas de/)).toContainText('33,33');
  await income.getByRole('button', { name: 'Salvar' }).click();
  await expect(income).toBeHidden();
  await expect(main.getByText('Venda da bicicleta (1/3)').filter({ visible: true })).toBeVisible();
});
