import AxeBuilder from '@axe-core/playwright';
import { expect, test } from './support/fixtures';

test('cofrinho: cria, guarda, resgata e encerra sem mudar o saldo (Q-30)', async ({ page }) => {
  await page.goto('/contas');
  await page.getByRole('button', { name: 'Criar primeira conta' }).click();
  const accountForm = page.getByRole('dialog', { name: 'Nova conta' });
  await accountForm.getByRole('textbox', { name: 'Nome' }).fill('Conta Corrente');
  await accountForm.getByLabel('Saldo inicial').fill('100000');
  await accountForm.getByRole('button', { name: 'Criar conta' }).click();
  await page.getByRole('link', { name: /Conta Corrente/ }).click();

  await page.getByRole('button', { name: 'Novo cofrinho' }).click();
  const form = page.getByRole('dialog', { name: 'Novo cofrinho' });
  await form.getByRole('textbox', { name: 'Nome' }).fill('Viagem');
  await form.getByLabel('Objetivo').fill('80000');
  await form.getByRole('button', { name: 'Criar cofrinho' }).click();
  await expect(form).toBeHidden();

  // Mais do que o disponível é recusado, com o motivo no campo.
  const main = page.getByRole('main');
  await main.getByRole('button', { name: 'Guardar em Viagem' }).click();
  const deposit = page.getByRole('dialog', { name: 'Guardar em Viagem' });
  await deposit.getByLabel('Valor').fill('100001');
  await deposit.getByRole('button', { name: 'Guardar' }).click();
  await expect(deposit.getByRole('alert')).toHaveText(/Disponível na conta: R\$\s1\.000,00/);
  await deposit.getByLabel('Valor').fill('20000');
  await deposit.getByRole('button', { name: 'Guardar' }).click();
  await expect(deposit).toBeHidden();

  await expect(main.getByText(/Saldo atual: R\$\s1\.000,00/)).toContainText(
    /Em cofrinhos: R\$\s200,00 · Disponível: R\$\s800,00/,
  );
  await expect(main.getByRole('progressbar', { name: 'Objetivo de Viagem' })).toHaveAttribute(
    'aria-valuenow',
    '25',
  );
  // Avisos passageiros ficam de fora: no meio da animação de saída, o contraste é parcial.
  const results = await new AxeBuilder({ page })
    .exclude('[data-sonner-toaster]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations).toEqual([]);

  // Detalhe: resgata uma parte e encerra devolvendo o resto.
  await main.getByRole('button', { name: /^Viagem/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Viagem', exact: true });
  await sheet.getByRole('button', { name: 'Resgatar' }).click();
  const withdraw = page.getByRole('dialog', { name: 'Resgatar de Viagem' });
  await withdraw.getByLabel('Valor').fill('5000');
  await withdraw.getByRole('button', { name: 'Resgatar', exact: true }).click();
  await expect(withdraw).toBeHidden();
  await expect(sheet.getByRole('listitem').filter({ hasText: 'Resgatado' })).toContainText('50,00');
  await sheet.getByRole('button', { name: 'Encerrar' }).click();
  const confirm = page.getByRole('alertdialog', { name: 'Encerrar cofrinho?' });
  await expect(confirm).toContainText('R$ 150,00');
  await confirm.getByRole('button', { name: 'Encerrar' }).click();
  await expect(sheet).toBeHidden();
  await expect(main.getByRole('button', { name: 'Ver encerrados (1)' })).toBeVisible();
  await expect(main.getByText('Em cofrinhos:')).toBeHidden();
  await expect(main.getByText('Nenhuma movimentação no período')).toBeVisible();
});

test('cofrinho nunca usado pode ser excluído', async ({ page }) => {
  await page.goto('/contas');
  await page.getByRole('button', { name: 'Criar primeira conta' }).click();
  const accountForm = page.getByRole('dialog', { name: 'Nova conta' });
  await accountForm.getByRole('textbox', { name: 'Nome' }).fill('Carteira');
  await accountForm.getByRole('button', { name: 'Criar conta' }).click();
  await page.getByRole('link', { name: /Carteira/ }).click();
  await page.getByRole('button', { name: 'Novo cofrinho' }).click();
  const form = page.getByRole('dialog', { name: 'Novo cofrinho' });
  await form.getByRole('textbox', { name: 'Nome' }).fill('Engano');
  await form.getByRole('button', { name: 'Criar cofrinho' }).click();
  await page
    .getByRole('main')
    .getByRole('button', { name: /^Engano/ })
    .click();
  const sheet = page.getByRole('dialog', { name: 'Engano' });
  await sheet.getByRole('button', { name: 'Excluir' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Excluir' }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole('main').getByText('Separe parte do saldo')).toBeVisible();
});
