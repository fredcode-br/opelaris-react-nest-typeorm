import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './support/fixtures';

async function choose(
  page: Page,
  scope: ReturnType<Page['getByRole']>,
  label: string,
  option: string,
) {
  await scope.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
  // Fechando, a lista ainda cobre o formulário por um instante.
  await expect(page.getByRole('listbox')).toHaveCount(0);
}

async function expectAccessible(page: Page) {
  // Avisos passageiros ficam de fora: no meio da animação de saída, o contraste é parcial.
  const results = await new AxeBuilder({ page })
    .exclude('[data-sonner-toaster]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations).toEqual([]);
}

test('despesa e receita recorrentes: cadastra pelo lançamento, edita as próximas e encerra (Q-33)', async ({
  page,
}) => {
  await page.goto('/contas');
  await page.getByRole('button', { name: 'Criar primeira conta' }).click();
  const account = page.getByRole('dialog', { name: 'Nova conta' });
  await account.getByRole('textbox', { name: 'Nome' }).fill('Conta Corrente');
  await account.getByRole('button', { name: 'Criar conta' }).click();
  await expect(account).toBeHidden();

  await page.goto('/movimentacoes');
  const main = page.getByRole('main');
  await main.getByRole('button', { name: 'Despesa', exact: true }).click();
  const single = page.getByRole('dialog', { name: 'Nova despesa', exact: true });
  await single.getByLabel('Valor').fill('150000');
  await single.getByRole('textbox', { name: 'Descrição' }).fill('Condomínio');
  await choose(page, single, 'Conta', 'Conta Corrente');
  await single.getByRole('switch', { name: 'Já foi paga' }).click();
  await single.getByRole('switch', { name: 'Despesa recorrente' }).click();

  // O que já foi digitado continua, na ida e na volta.
  const form = page.getByRole('dialog', { name: 'Nova despesa recorrente' });
  await expect(form.getByLabel('Valor de cada vez')).toHaveValue(/1\.500,00/);
  await expect(form.getByRole('switch', { name: 'A de hoje já foi paga' })).toBeChecked();
  await form.getByRole('switch', { name: 'Despesa recorrente' }).click();
  await expect(single.getByRole('textbox', { name: 'Descrição' })).toHaveValue('Condomínio');
  await expect(single.getByRole('switch', { name: 'Já foi paga' })).toBeChecked();
  await single.getByRole('switch', { name: 'Despesa recorrente' }).click();
  await expect(form.getByRole('combobox', { name: 'Conta' })).toContainText('Conta Corrente');
  await expect(form.getByRole('combobox', { name: 'Repete' })).toContainText('Mensal');
  await choose(page, form, 'Categoria', 'Casa e Moradia (geral)');
  await expectAccessible(page);
  await form.getByRole('button', { name: 'Salvar' }).click();
  await expect(form).toBeHidden();

  await main.getByRole('button', { name: 'Receita', exact: true }).click();
  const income = page.getByRole('dialog', { name: 'Nova receita', exact: true });
  await income.getByRole('switch', { name: 'Receita recorrente' }).click();
  const salary = page.getByRole('dialog', { name: 'Nova receita recorrente' });
  await salary.getByLabel('Valor de cada vez').fill('500000');
  await salary.getByRole('textbox', { name: 'Descrição' }).fill('Salário');
  await choose(page, salary, 'Conta', 'Conta Corrente');
  await choose(page, salary, 'Categoria', 'Salário');
  await salary.getByRole('button', { name: 'Salvar' }).click();
  await expect(salary).toBeHidden();

  await main.getByRole('link', { name: 'Recorrentes' }).click();
  await expect(
    main.getByRole('button', { name: /Salário.*Mensal · Conta Corrente/ }),
  ).toBeVisible();
  await main.getByRole('button', { name: /Condomínio/ }).click();
  const detail = page.getByRole('dialog', { name: 'Condomínio' });
  const launched = detail.getByRole('region', { name: 'Lançamentos (13)' });
  await expect(launched.getByText('· paga')).toBeVisible();
  await expect(launched.getByText('· pendente')).toHaveCount(12);
  await expectAccessible(page);

  await detail.getByRole('button', { name: 'Editar próximas' }).click();
  const edit = page.getByRole('dialog', { name: 'Editar despesa recorrente' });
  await edit.getByLabel('Valor de cada vez').fill('160000');
  await expect(edit.getByLabel('Meses à frente')).toHaveValue('12');
  await edit.getByLabel('Meses à frente').fill('6');
  await edit.getByRole('button', { name: 'Salvar' }).click();
  await expect(edit).toBeHidden();
  await main.getByRole('button', { name: /Condomínio.*1\.600,00/ }).click();
  const fewer = detail.getByRole('region', { name: 'Lançamentos (7)' });
  await expect(fewer.getByText(/1\.500,00/)).toHaveCount(1);
  await expect(fewer.getByText(/1\.600,00/)).toHaveCount(6);

  // Encerrar tira só os próximos, ainda em aberto.
  await fewer
    .getByRole('button', { name: /^Ver lançamento de/ })
    .first()
    .click();
  // Da edição do lançamento também se chega às próximas.
  await page.getByRole('dialog').getByRole('button', { name: 'Editar', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Editar as próximas' }).click();
  await expect(edit.getByLabel('Meses à frente')).toHaveValue('6');
  await edit.getByRole('button', { name: 'Cancelar' }).click();
  await expect(edit).toBeHidden();
  await main.getByRole('button', { name: /Condomínio/ }).click();
  await detail.getByRole('button', { name: 'Encerrar' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Encerrar' }).click();
  await expect(detail.getByText('Encerrada', { exact: true })).toBeVisible();
  await expect(detail.getByRole('region', { name: 'Lançamentos (1)' })).toBeVisible();
});

test('recorrentes: "Nova recorrente" alterna entre despesa, receita e cartão', async ({ page }) => {
  await page.goto('/cartoes/recorrentes');
  await expect(page).toHaveURL(/\/recorrentes$/);
  await page.getByRole('main').getByRole('button', { name: 'Nova recorrente' }).click();
  const form = page.getByRole('dialog');
  await expect(form.getByRole('combobox', { name: 'Conta' })).toBeVisible();
  await form.getByRole('radio', { name: 'No cartão' }).click();
  await expect(form.getByRole('combobox', { name: 'Cartão' })).toBeVisible();
  await expect(form.getByLabel('Primeira cobrança')).toBeVisible();
  await form.getByRole('radio', { name: 'Receita' }).click();
  await expect(form.getByLabel('Primeiro recebimento')).toBeVisible();
  await expect(form.getByRole('combobox', { name: 'Conta' })).toBeVisible();
});
