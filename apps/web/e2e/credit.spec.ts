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
}

async function newPurchase(
  page: Page,
  {
    total,
    description,
    installments,
  }: { total: string; description: string; installments: string },
) {
  await page.getByRole('button', { name: 'Nova compra' }).first().click();
  const form = page.getByRole('dialog', { name: 'Nova compra no cartão' });
  // Com um único cartão ativo, ele já vem escolhido.
  await expect(form.getByRole('combobox', { name: 'Cartão' })).toContainText('Cartão Roxo');
  await form.getByLabel('Valor total').fill(total);
  await form.getByRole('textbox', { name: 'Descrição' }).fill(description);
  await choose(page, form, 'Categoria', 'Compras (geral)');
  await form.getByRole('spinbutton', { name: 'Parcelas' }).fill(installments);
  return form;
}

test('cartão: compra parcelada, limite, confirmação acima do limite e pagamento da fatura (CT010, CT011, UC004, UC005)', async ({
  page,
}) => {
  await createAccount(page, 'Conta Corrente', '200000');

  // Cadastro do cartão (RF063, RF064): sem número, CVV ou senha (RF071).
  await page.goto('/cartoes');
  await page.getByRole('button', { name: 'Cadastrar primeiro cartão' }).click();
  const cardForm = page.getByRole('dialog', { name: 'Novo cartão' });
  await expect(
    cardForm.getByText('Não pedimos número, código de segurança nem senha'),
  ).toBeVisible();
  await cardForm.getByRole('textbox', { name: 'Nome' }).fill('Cartão Roxo');
  await cardForm.getByLabel('Limite').fill('100000');
  await cardForm.getByRole('spinbutton', { name: 'Dia de fechamento' }).fill('5');
  await cardForm.getByRole('spinbutton', { name: 'Dia de vencimento' }).fill('12');
  await choose(page, cardForm, 'Conta para pagar a fatura', 'Conta Corrente');
  await cardForm.getByRole('button', { name: 'Cadastrar cartão' }).click();
  await expect(cardForm).toBeHidden();

  await page.getByRole('link', { name: /Cartão Roxo/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Cartão Roxo' })).toBeVisible();

  // Compra em 3x: compromete o valor integral do limite (RF087) e a 1ª parcela entra na fatura atual.
  const form = await newPurchase(page, {
    total: '90000',
    description: 'Geladeira',
    installments: '3',
  });
  await expect(form.getByText('3x de R$ 300,00')).toBeVisible();
  await form.getByRole('button', { name: 'Salvar' }).click();
  await expect(form).toBeHidden();
  await expect(page.getByText('Fatura atual', { exact: false }).first()).toBeVisible();
  await expect(page.getByText('Parcela 1/3').first()).toBeVisible();
  await expect(page.getByText('Disponível').locator('..')).toContainText('R$ 100,00');

  // Acima do limite: pede confirmação antes de registrar (UC004).
  const over = await newPurchase(page, { total: '20000', description: 'Fone', installments: '1' });
  await over.getByRole('button', { name: 'Salvar' }).click();
  const confirm = page.getByRole('alertdialog', { name: 'Compra acima do limite' });
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Registrar mesmo assim' }).click();
  await expect(over).toBeHidden();
  await expect(page.getByText('Acima do limite em')).toContainText('R$ 100,00');

  // Axe na tela do cartão com fatura, compras e limite excedido.
  // Avisos passageiros ficam de fora: no meio da animação de saída, o contraste é parcial.
  const results = await new AxeBuilder({ page })
    .exclude('[data-sonner-toaster]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations).toEqual([]);

  // Antecipação parcial e depois total da fatura atual, com a conta padrão do cartão (CT011, Q-39).
  const payButton = page.getByRole('button', { name: 'Antecipar pagamento' });
  const pay = page.getByRole('dialog', { name: 'Antecipar pagamento da fatura' });
  await payButton.click();
  await expect(pay.getByRole('combobox', { name: 'Conta' })).toContainText('Conta Corrente');
  await expect(pay.getByText('Será pago')).toContainText('R$ 500,00');
  await pay.getByRole('radio', { name: 'Parcial' }).click();
  await pay.getByRole('button', { name: 'Antecipar' }).click();
  await expect(pay.getByText('Informe um valor.')).toBeVisible();
  await pay.getByLabel('Valor').fill('20000');
  await expect(pay.getByText(/Ainda faltará R\$\s300,00/)).toBeVisible();
  const dialogResults = await new AxeBuilder({ page })
    .include('[role="dialog"]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(dialogResults.violations).toEqual([]);
  await pay.getByRole('button', { name: 'Antecipar' }).click();
  await expect(pay).toBeHidden();
  await expect(page.getByText('Parcialmente paga', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/· Antecipado/)).toBeVisible();
  await payButton.click();
  await expect(pay.getByText('Será pago')).toContainText('R$ 300,00');
  await pay.getByRole('button', { name: 'Antecipar' }).click();
  await expect(pay).toBeHidden();
  await expect(page.getByText('Paga', { exact: true }).first()).toBeVisible();
  await expect(payButton).toBeHidden();

  // Fatura que ainda não abriu também aceita antecipação.
  await page.getByRole('button', { name: 'Próxima fatura' }).click();
  await expect(page.getByText('Fatura futura', { exact: false }).first()).toBeVisible();
  await payButton.click();
  await expect(pay.getByText('Será pago')).toContainText('R$ 300,00');
  await pay.getByRole('button', { name: 'Antecipar' }).click();
  await expect(pay).toBeHidden();
  await expect(page.getByText('Pagamento de R$ 300,00')).toBeVisible();

  // O pagamento reduz o saldo da conta sem gerar nova despesa (RF079).
  await page.goto('/contas');
  await expect(
    page
      .getByRole('main')
      .getByRole('listitem')
      .filter({ has: page.getByText('Conta Corrente', { exact: true }) })
      .locator('[data-money]'),
  ).toHaveText('R$ 1.200,00');
  await page.goto('/movimentacoes');
  await expect(page.getByText('Nenhum lançamento neste mês')).toBeVisible();
});

test('compra: detalhe com parcelas, estorno parcial como crédito e histórico (RF091, RF093)', async ({
  page,
}) => {
  await page.goto('/cartoes');
  await page.getByRole('button', { name: 'Cadastrar primeiro cartão' }).click();
  const cardForm = page.getByRole('dialog', { name: 'Novo cartão' });
  await cardForm.getByRole('textbox', { name: 'Nome' }).fill('Cartão Roxo');
  await cardForm.getByLabel('Limite').fill('500000');
  await cardForm.getByRole('spinbutton', { name: 'Dia de fechamento' }).fill('5');
  await cardForm.getByRole('spinbutton', { name: 'Dia de vencimento' }).fill('12');
  await cardForm.getByRole('button', { name: 'Cadastrar cartão' }).click();
  await expect(cardForm).toBeHidden();

  const form = await newPurchase(page, {
    total: '60000',
    description: 'Bicicleta',
    installments: '2',
  });
  await form.getByRole('button', { name: 'Salvar' }).click();
  await expect(form).toBeHidden();

  await page.getByRole('link', { name: /Cartão Roxo/ }).click();
  await page.getByRole('button', { name: /^Bicicleta Parcela 1\/2/ }).click();
  const detail = page.getByRole('dialog', { name: 'Bicicleta' });
  await expect(detail.getByText('2 parcelas · 0 paga(s)')).toBeVisible();
  await expect(detail.getByText('1/2', { exact: true })).toBeVisible();
  await expect(detail.getByText('Na fatura atual')).toBeVisible();
  await expect(detail.getByText('Futura')).toBeVisible();

  await detail.getByRole('button', { name: 'Estornar parte' }).click();
  const refund = page.getByRole('dialog', { name: 'Estornar parte da compra' });
  await refund.getByLabel('Valor estornado').fill('5000');
  await refund.getByRole('button', { name: 'Estornar' }).click();
  await expect(refund).toBeHidden();
  await expect(detail.getByRole('heading', { name: 'Créditos' })).toBeVisible();
  await expect(detail.getByText('+R$ 50,00')).toBeVisible();
  await expect(detail.getByText(/Estorno de R\$\s50,00/)).toBeVisible();

  // Cancelar leva junto o estorno ainda não faturado (Q-38).
  await detail.getByRole('button', { name: 'Cancelar' }).click();
  await page
    .getByRole('alertdialog', { name: 'Cancelar compra?' })
    .getByRole('button', { name: 'Cancelar compra' })
    .click();
  await expect(detail.getByText('Cancelado', { exact: true })).toBeVisible();
  await expect(detail.getByRole('heading', { name: 'Créditos' })).toBeHidden();
});

test('centavos: ajusta o valor das parcelas e o da fatura (Q-36, Q-37)', async ({ page }) => {
  await page.goto('/cartoes');
  await page.getByRole('button', { name: 'Cadastrar primeiro cartão' }).click();
  const cardForm = page.getByRole('dialog', { name: 'Novo cartão' });
  await cardForm.getByRole('textbox', { name: 'Nome' }).fill('Cartão Roxo');
  await cardForm.getByLabel('Limite').fill('500000');
  await cardForm.getByRole('spinbutton', { name: 'Dia de fechamento' }).fill('5');
  await cardForm.getByRole('spinbutton', { name: 'Dia de vencimento' }).fill('12');
  await cardForm.getByRole('button', { name: 'Cadastrar cartão' }).click();
  await expect(cardForm).toBeHidden();
  const form = await newPurchase(page, {
    total: '10000',
    description: 'Livros',
    installments: '3',
  });
  await form.getByRole('button', { name: 'Salvar' }).click();
  await expect(form).toBeHidden();
  await page.getByRole('link', { name: /Cartão Roxo/ }).click();

  // Parcelas: a soma precisa bater com o total.
  await page.getByRole('button', { name: /^Livros Parcela 1\/3/ }).click();
  const detail = page.getByRole('dialog', { name: 'Livros' });
  await detail.getByRole('button', { name: 'Ajustar valores' }).click();
  const amounts = page.getByRole('dialog', { name: 'Ajustar valor das parcelas' });
  await amounts.getByLabel('Parcela 1').fill('3333');
  await expect(amounts.getByText('Falta distribuir')).toContainText('R$ 0,01');
  await amounts.getByRole('button', { name: 'Salvar' }).click();
  await expect(amounts.getByRole('alert')).toContainText('precisa ser igual ao total');
  await amounts.getByRole('button', { name: 'Acertar na parcela 3' }).click();
  await expect(amounts.getByLabel('Parcela 3')).toHaveValue(/33,34/);
  const results = await new AxeBuilder({ page })
    .include('[role="dialog"]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations).toEqual([]);
  await amounts.getByRole('button', { name: 'Salvar' }).click();
  await expect(amounts).toBeHidden();
  await expect(detail.getByText(/3ª: R\$\s33,33 → R\$\s33,34/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(detail).toBeHidden();

  // Fatura: o valor do banco gera um ajuste de −1 centavo, que pode ser removido.
  await page.getByRole('button', { name: 'Ajustar valor' }).click();
  const adjust = page.getByRole('dialog', { name: 'Ajustar valor da fatura' });
  await adjust.getByLabel('Valor cobrado pelo banco').fill('3332');
  await expect(adjust.getByText('Ajuste a lançar:')).toContainText('-R$ 0,01');
  await adjust.getByRole('button', { name: 'Ajustar' }).click();
  await expect(adjust).toBeHidden();
  const total = page.getByText('Total', { exact: true }).locator('..');
  await expect(total).toContainText('R$ 33,32');
  await expect(
    page.getByRole('listitem').filter({ hasText: 'Ajuste · Outros' }).locator('[data-money]'),
  ).toHaveText('-R$ 0,01');
  await page.getByRole('button', { name: 'Remover ajuste Ajuste de valor' }).click();
  await page
    .getByRole('alertdialog', { name: 'Remover ajuste?' })
    .getByRole('button', { name: 'Remover' })
    .click();
  await expect(total).toContainText('R$ 33,33');
});
