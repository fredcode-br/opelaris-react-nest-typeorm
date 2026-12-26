import AxeBuilder from '@axe-core/playwright';
import { test as publicTest, type Page } from '@playwright/test';
import { expect, test } from './support/fixtures';

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations).toEqual([]);
}

const kpi = (page: Page, name: string) =>
  page.getByRole('region', { name: 'Indicadores do mês' }).locator(':scope > *', { hasText: name });

async function openFilters(page: Page, isMobile: boolean) {
  if (isMobile)
    await page.getByRole('button', { name: /Filtrar e comparar|Filtros ativos/ }).click();
}

publicTest(
  'demonstração: entra sem cadastro, explora o painel e sai apagando tudo (RF131, CT009)',
  async ({ page, isMobile }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/entrar');
    await page.getByRole('button', { name: 'Explorar demonstração' }).click();
    await expect(page).toHaveURL('/');
    await expect(page.getByRole('region', { name: 'Demonstração' })).toBeVisible();

    // Camada 1 e 2: indicadores e vencimentos com dados reais da demonstração.
    await expect(kpi(page, 'Saldo atual')).toContainText('R$');
    const due = page.getByRole('list', { name: 'Vencimentos' });
    await expect(due.getByText('Conta de água')).toBeVisible();
    await expect(due.getByText(/Atrasado há/)).toBeVisible();
    await expect(
      page.getByRole('list', { name: 'Últimas movimentações' }).getByRole('listitem'),
    ).toHaveCount(5);
    await expectNoViolations(page);

    // Painel cheio sem rolagem horizontal a partir de 360 px (RNF001).
    const viewport = page.viewportSize();
    await page.setViewportSize({ width: 360, height: 740 });
    await expect(page.getByRole('heading', { name: 'Evolução do saldo' })).toBeVisible();
    // Os gráficos se ajustam à nova largura logo após o redimensionamento: espera assentar.
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      )
      .toBeLessThanOrEqual(0);
    if (viewport) await page.setViewportSize(viewport);

    // Detalhamento de um indicador (RF060).
    await kpi(page, 'Despesas').click();
    const sheet = page.getByRole('dialog', { name: 'Despesas do mês' });
    await expect(sheet.getByRole('button', { name: /^Aluguel/ })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();

    // Rosca por categoria e por subcategoria (RF053).
    // Só na rosca: conforme o dia do mês, há um Supermercado também nas movimentações recentes.
    const byCategory = page.getByRole('list', { name: /: valores por categoria$/ });
    await expect(byCategory.getByRole('button').first()).toBeVisible();
    await expect(byCategory.getByRole('button', { name: /^Supermercado/ })).toHaveCount(0);
    await page.getByRole('radio', { name: 'Subcategorias' }).click();
    await expect(byCategory.getByRole('button', { name: /^Supermercado/ })).toBeVisible();

    // Filtro por conta muda o saldo (RF052).
    await openFilters(page, isMobile);
    await page.getByRole('combobox', { name: 'Conta' }).click();
    await page.getByRole('option', { name: 'Carteira' }).click();
    await expect(kpi(page, 'Saldo atual')).toContainText('Saldo de hoje da conta.');

    // Previsão com outro horizonte (RF056).
    await page.getByRole('radio', { name: '90 dias' }).click();
    await expect(page.getByRole('heading', { name: 'Saldo nos próximos 90 dias' })).toBeVisible();

    // Configurações da demonstração não oferecem e-mail, senha nem exclusão (Q-25).
    await page.goto('/configuracoes');
    await expect(page.getByRole('heading', { name: 'Conta de demonstração' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Excluir/ })).toHaveCount(0);

    // Sair apaga tudo e volta à entrada.
    await page.getByRole('button', { name: 'Sair da demonstração' }).click();
    await page
      .getByRole('alertdialog', { name: 'Sair da demonstração?' })
      .getByRole('button', { name: 'Sair e apagar' })
      .click();
    await expect(page).toHaveURL(/\/entrar/);
    await page.goto('/');
    await expect(page).toHaveURL(/\/entrar/);
  },
);

test('painel do usuário: conta nova começa vazia e os lançamentos aparecem na hora', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Comece pela sua primeira conta' })).toBeVisible();
  await page.getByRole('link', { name: 'Cadastrar conta' }).click();
  await page
    .getByRole('button', { name: /Nova conta|Criar primeira conta/ })
    .first()
    .click();
  const account = page.getByRole('dialog', { name: 'Nova conta' });
  await account.getByRole('textbox', { name: 'Nome' }).fill('Conta Corrente');
  await account.getByLabel('Saldo inicial').fill('500000');
  await account.getByRole('button', { name: 'Criar conta' }).click();
  await expect(account).toBeHidden();

  await page.goto('/');
  await expect(kpi(page, 'Saldo atual')).toContainText('R$ 5.000,00');
  await expect(kpi(page, 'Despesas')).toContainText('R$ 0,00');
  await expect(page.getByText('Nada vencendo')).toBeVisible();

  // Atalho: despesa pendente que vence hoje entra em "A pagar" e nos vencimentos, não no saldo.
  await page.getByRole('button', { name: 'Nova despesa' }).click();
  const form = page.getByRole('dialog', { name: 'Nova despesa' });
  await form.getByLabel('Valor').fill('12345');
  await form.getByRole('textbox', { name: 'Descrição' }).fill('Conta de luz');
  await form.getByRole('combobox', { name: 'Categoria' }).click();
  await page.getByRole('option', { name: 'Energia', exact: true }).click();
  await form.getByRole('combobox', { name: 'Conta' }).click();
  await page.getByRole('option', { name: 'Conta Corrente', exact: true }).click();
  await form.getByRole('button', { name: 'Salvar' }).click();
  await expect(form).toBeHidden();

  await expect(kpi(page, 'Saldo atual')).toContainText('R$ 5.000,00');
  await expect(kpi(page, 'Despesas')).toContainText('Previsto: R$ 123,45');
  const due = page.getByRole('list', { name: 'Vencimentos' });
  await expect(due.getByRole('button', { name: /Conta de luz/ })).toContainText('Vence hoje');
  await expect(page.getByRole('button', { name: '1 aviso' })).toBeVisible();
});
