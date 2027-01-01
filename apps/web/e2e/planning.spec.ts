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

async function paidEntry(
  page: Page,
  kind: 'Despesa' | 'Receita',
  { amount, description, category }: { amount: string; description: string; category: string },
) {
  await page.getByRole('button', { name: 'Novo lançamento' }).first().click();
  await page
    .getByRole('dialog', { name: 'Novo lançamento' })
    .getByRole('button', { name: new RegExp(`^${kind}`) })
    .click();
  const form = page.getByRole('dialog', {
    name: kind === 'Despesa' ? 'Nova despesa' : 'Nova receita',
  });
  await form.getByLabel('Valor').fill(amount);
  await form.getByRole('textbox', { name: 'Descrição' }).fill(description);
  const [parent, child] = category.split(' › ');
  await form.getByRole('combobox', { name: 'Categoria' }).click();
  const options = child ? page.getByRole('group', { name: parent, exact: true }) : page;
  await options.getByRole('option', { name: child ?? category, exact: true }).click();
  await choose(page, form, 'Conta', 'Conta Corrente');
  await form.getByRole('switch', { name: /Já foi (paga|recebida)/ }).click();
  await form.getByRole('button', { name: 'Salvar' }).click();
  await expect(form).toBeHidden();
}

test('planejamento: limite com aviso de 80% sem bloquear, meta e gastos por categoria (CT017, CT018, CT019)', async ({
  page,
}) => {
  await page.goto('/contas');
  await page
    .getByRole('button', { name: /Nova conta|Criar primeira conta/ })
    .first()
    .click();
  const account = page.getByRole('dialog', { name: 'Nova conta' });
  await account.getByRole('textbox', { name: 'Nome' }).fill('Conta Corrente');
  await account.getByLabel('Saldo inicial').fill('500000');
  await account.getByRole('button', { name: 'Criar conta' }).click();
  await expect(account).toBeHidden();

  // Limite de R$ 500 em Alimentação (inclui as subcategorias — RN027).
  await page.goto('/planejamento');
  await page.getByRole('button', { name: 'Novo limite' }).first().click();
  const limitForm = page.getByRole('dialog', { name: 'Novo limite de despesa' });
  await choose(page, limitForm, 'Categoria', 'Alimentação (geral)');
  await limitForm.getByLabel('Limite do mês').fill('50000');
  await limitForm.getByRole('button', { name: 'Salvar' }).click();
  await expect(limitForm).toBeHidden();
  await expect(page.getByText('Dentro do limite · 0%')).toBeVisible();

  // R$ 100 direto + R$ 320 em subcategoria = R$ 420 (84%): aviso, sem bloquear.
  await paidEntry(page, 'Despesa', {
    amount: '10000',
    description: 'Feira',
    category: 'Alimentação (geral)',
  });
  await paidEntry(page, 'Despesa', {
    amount: '32000',
    description: 'Mercado',
    category: 'Supermercado',
  });
  await expect(page.getByText('Alimentação: você já usou 84% do limite.').first()).toBeVisible();
  await expect(page.getByText('Atenção: 80% do limite · 84%')).toBeVisible();
  await expect(page.getByRole('button', { name: '1 aviso' })).toBeVisible();

  // Passar do limite continua permitido (CT019).
  await paidEntry(page, 'Despesa', {
    amount: '13000',
    description: 'Restaurante',
    category: 'Alimentação › Restaurante',
  });
  await expect(
    page.getByText(/Alimentação: limite excedido em R\$\s50,00\./).first(),
  ).toBeVisible();
  await expect(page.getByText('Limite excedido · 110%')).toBeVisible();

  // Meta de receita: R$ 1.000, recebidos R$ 600 → 60%, faltam R$ 400 (CT018).
  await page.getByRole('button', { name: 'Nova meta' }).first().click();
  const goalForm = page.getByRole('dialog', { name: 'Nova meta de receita' });
  await choose(page, goalForm, 'Categoria', 'Salário');
  await goalForm.getByLabel('Meta do mês').fill('100000');
  await goalForm.getByRole('button', { name: 'Salvar' }).click();
  await expect(goalForm).toBeHidden();
  await paidEntry(page, 'Receita', {
    amount: '60000',
    description: 'Salário',
    category: 'Salário',
  });
  await expect(page.getByText('Em andamento · 60%')).toBeVisible();
  await expect(page.getByText(/Faltam R\$\s400,00/)).toBeVisible();

  // Repetir o limite nos próximos meses (RF109).
  await page.getByRole('button', { name: 'Ações do limite de Alimentação' }).click();
  await page.getByRole('menuitem', { name: 'Repetir nos próximos meses' }).click();
  const repeat = page.getByRole('dialog', { name: 'Repetir nos próximos meses' });
  await repeat.getByRole('button', { name: 'Repetir' }).click();
  await expect(page.getByText('Repetido em 3 meses.')).toBeVisible();
  await page.getByRole('button', { name: 'Próximo mês' }).click();
  await expect(page.getByText(/R\$\s0,00 de R\$\s500,00/)).toBeVisible();

  // Gastos por categoria: Alimentação consolida R$ 550 com subcategorias (CT017).
  await page.goto('/gastos');
  const list = page.getByRole('region', { name: 'Por categoria' });
  await expect(list.getByRole('button', { name: /Alimentação.*R\$\s550,00/ })).toBeVisible();
  await list.getByRole('button', { name: 'Ver subcategorias (2)' }).click();
  await expect(list.getByText('Direto em Alimentação')).toBeVisible();
  await list.getByRole('button', { name: /Supermercado.*R\$\s320,00/ }).click();
  const sheet = page.getByRole('dialog', { name: /Supermercado/ });
  await expect(sheet.getByRole('button', { name: /Mercado/ })).toBeVisible();

  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(results.violations).toEqual([]);
});
