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
}

async function expectAccessible(page: Page) {
  // Avisos passageiros ficam de fora: no meio da animação de saída, o contraste é parcial.
  const results = await new AxeBuilder({ page })
    .exclude('[data-sonner-toaster]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations).toEqual([]);
}

test('pessoa: cadastra, atribui receita e compra no cartão, e exclui sem perder as movimentações (Q-31)', async ({
  page,
}) => {
  await page.goto('/contas');
  await page.getByRole('button', { name: 'Criar primeira conta' }).click();
  const account = page.getByRole('dialog', { name: 'Nova conta' });
  await account.getByRole('textbox', { name: 'Nome' }).fill('Conta Corrente');
  await account.getByRole('button', { name: 'Criar conta' }).click();
  await expect(account).toBeHidden();
  await page.goto('/cartoes');
  await page.getByRole('button', { name: 'Cadastrar primeiro cartão' }).click();
  const card = page.getByRole('dialog', { name: 'Novo cartão' });
  await card.getByRole('textbox', { name: 'Nome' }).fill('Cartão Roxo');
  await card.getByLabel('Limite').fill('100000');
  await card.getByLabel('Dia de fechamento').fill('5');
  await card.getByLabel('Dia de vencimento').fill('12');
  await card.getByRole('button', { name: 'Cadastrar cartão' }).click();
  await expect(card).toBeHidden();

  await page.goto('/pessoas');
  const main = page.getByRole('main');
  await expect(main.getByText('ainda não está ligado')).toBeVisible();
  await main.getByRole('button', { name: 'Nova pessoa' }).click();
  const form = page.getByRole('dialog', { name: 'Nova pessoa' });
  await form.getByRole('textbox', { name: 'Nome' }).fill('Ana');
  await form.getByLabel('Telefone com WhatsApp').fill('123');
  await form.getByRole('button', { name: 'Cadastrar' }).click();
  await expect(form.getByRole('alert')).toBeVisible();
  await expectAccessible(page);
  await form.getByLabel('Telefone com WhatsApp').fill('11987654321');
  await form.getByRole('button', { name: 'Cadastrar' }).click();
  await expect(form).toBeHidden();
  await expect(main.getByRole('button', { name: /^Ana/ })).toContainText('(11) 98765-4321');

  await page.goto('/movimentacoes');
  await main.getByRole('button', { name: 'Receita', exact: true }).click();
  const income = page.getByRole('dialog', { name: 'Nova receita' });
  await income.getByLabel('Valor').fill('5000');
  await income.getByRole('textbox', { name: 'Descrição' }).fill('Empréstimo');
  await choose(page, income, 'Categoria', 'Salário');
  await choose(page, income, 'Conta', 'Conta Corrente');
  await choose(page, income, 'Responsável', 'Ana');
  await income.getByRole('button', { name: 'Salvar' }).click();
  await expect(income).toBeHidden();

  await page.goto('/cartoes');
  await page.getByRole('button', { name: 'Nova compra' }).first().click();
  const purchase = page.getByRole('dialog', { name: 'Nova compra no cartão' });
  await expect(purchase.getByRole('combobox', { name: 'Cartão' })).toContainText('Cartão Roxo');
  await purchase.getByLabel('Valor total').fill('30000');
  await purchase.getByRole('textbox', { name: 'Descrição' }).fill('Tênis');
  await choose(page, purchase, 'Categoria', 'Compras (geral)');
  await purchase.getByRole('spinbutton', { name: 'Parcelas' }).fill('3');
  await choose(page, purchase, 'Responsável', 'Ana');
  await purchase.getByRole('button', { name: 'Salvar' }).click();
  await expect(purchase).toBeHidden();

  await page.goto('/pessoas');
  await expect(main.getByRole('button', { name: /^Ana/ })).toContainText(/R\$\s350,00/);
  await main.getByRole('button', { name: /^Ana/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Ana' });
  await expect(sheet.getByRole('listitem')).toHaveCount(4);
  await expectAccessible(page);
  await sheet.getByRole('button', { name: 'Ver Ana Cartão Roxo' }).first().click();
  // Cada fatura vira uma receita com o que é da pessoa, no fechamento (Q-32).
  const receivable = page.getByRole('dialog', { name: 'Ana Cartão Roxo' });
  await expect(receivable.getByText('Soma as compras desta pessoa na fatura')).toBeVisible();
  await expectAccessible(page);
  await receivable.getByRole('button', { name: 'Editar' }).click();
  const locked = page.getByRole('dialog', { name: 'Editar receita' });
  await expect(locked.getByLabel('Valor')).toBeDisabled();
  await locked.getByLabel('Observações').fill('Combinado por mês');
  await locked.getByRole('button', { name: 'Salvar' }).click();
  await expect(locked).toBeHidden();
  await main.getByRole('button', { name: /^Ana/ }).click();
  await sheet.getByRole('button', { name: 'Ver Ana Cartão Roxo' }).first().click();
  await expect(receivable.getByText('Combinado por mês')).toBeVisible();
  await receivable.getByRole('button', { name: 'Ver Tênis (1/3)' }).click();
  await expect(receivable.getByText('Compras no cartão')).toBeHidden();
  const detail = page.getByRole('dialog', { name: 'Tênis', exact: true });
  await expect(detail.getByText('Responsável')).toBeVisible();
  // Editar outra coisa mantém a pessoa.
  await detail.getByRole('button', { name: 'Editar' }).click();
  const edit = page.getByRole('dialog', { name: 'Editar compra no cartão' });
  await expect(edit.getByRole('combobox', { name: 'Responsável' })).toContainText('Ana');
  await edit.getByRole('textbox', { name: 'Descrição' }).fill('Tênis novo');
  await edit.getByRole('button', { name: 'Salvar' }).click();
  await expect(edit).toBeHidden();

  await main.getByRole('button', { name: /^Ana/ }).click();
  await expect(sheet.getByText('Tênis novo (1/3)')).toBeVisible();
  await sheet.getByRole('button', { name: 'Excluir' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Excluir' }).click();
  await expect(sheet).toBeHidden();
  await expect(main.getByText('Nenhuma pessoa cadastrada')).toBeVisible();
  await page.goto('/movimentacoes');
  // A tabela (desktop) e a lista (celular) estão no HTML; só uma aparece.
  await expect(main.getByText('Empréstimo').filter({ visible: true })).toBeVisible();
  await expect(main.getByText(/Ana Cartão Roxo|Tênis/).filter({ visible: true })).toHaveCount(0);
});
