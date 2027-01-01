import AxeBuilder from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './support/fixtures';

async function createCard(page: Page, closing = '10', due = '17') {
  await page.goto('/cartoes');
  await page.getByRole('button', { name: 'Cadastrar primeiro cartão' }).click();
  const dialog = page.getByRole('dialog', { name: 'Novo cartão' });
  await dialog.getByRole('textbox', { name: 'Nome' }).fill('Cartão Roxo');
  await dialog.getByLabel('Limite').fill('1000000');
  await dialog.getByLabel('Dia de fechamento').fill(closing);
  await dialog.getByLabel('Dia de vencimento').fill(due);
  await dialog.getByRole('button', { name: 'Cadastrar' }).click();
  await expect(dialog).toBeHidden();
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

/** Espera terminarem as animações do próprio elemento (abertura de painel ou lista). */
const animationsEnd = (locator: Locator) =>
  locator.evaluate(async (element) => {
    await Promise.allSettled(element.getAnimations().map((animation) => animation.finished));
  });

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(results.violations).toEqual([]);
}

test('compra: duplicar deixa apagar e trocar o valor; categorias rolam e o filtro volta para todas', async ({
  page,
}) => {
  await createCard(page);
  await page.getByRole('button', { name: 'Nova compra' }).first().click();
  const form = page.getByRole('dialog', { name: 'Nova compra no cartão' });
  await form.getByLabel('Valor total').fill('360000');
  await form.getByRole('textbox', { name: 'Descrição' }).fill('Geladeira');

  // A lista abre junto ao campo, sem cobrir a tela, e rola já na primeira volta da roda.
  const category = form.getByRole('combobox', { name: 'Categoria' });
  // A prévia da fatura chega da API e, no celular, empurra o campo para cima: espera por ela.
  await expect(form.getByText(/Entra na fatura/)).toBeVisible();
  await animationsEnd(form);
  // Com a lista aberta, o campo sai da árvore acessível: a posição é medida antes.
  const field = await category.boundingBox();
  await category.click();
  const list = page.locator('[data-slot="popover-content"]');
  await expect(list).toBeVisible();
  await animationsEnd(list);
  const box = await list.boundingBox();
  if (!field || !box) throw new Error('Lista de categorias sem posição');
  expect(box.height).toBeLessThanOrEqual(390);
  expect(
    Math.min(Math.abs(box.y - (field.y + field.height)), Math.abs(box.y + box.height - field.y)),
  ).toBeLessThan(12);
  const scrollTop = () =>
    page.evaluate(() => document.querySelector('[data-slot="command-list"]')?.scrollTop ?? -1);
  await page.mouse.move(box.x + 60, box.y + box.height / 2);
  await page.mouse.wheel(0, 100);
  await expect.poll(scrollTop).toBeGreaterThan(50);
  // A busca ignora acentos e acha também pela principal.
  await page.getByRole('combobox', { name: 'Buscar categoria' }).fill('veiculos manutencao');
  await expect(page.getByRole('option')).toHaveCount(1);
  await page.getByRole('option', { name: 'Manutenção Veicular', exact: true }).click();
  await expect(category).toContainText('Veículos e Transporte › Manutenção Veicular');
  // O nome longo não alarga o campo por cima do vizinho.
  await expect.poll(async () => (await category.boundingBox())?.width).toBe(field.width);
  await form.getByRole('button', { name: 'Salvar' }).click();
  await expect(form).toBeHidden();

  await page
    .getByRole('link', { name: /Cartão Roxo/ })
    .first()
    .click();
  const purchases = page.getByRole('region', { name: 'Compras' });
  // No celular, os filtros ficam recolhidos num botão.
  if ((page.viewportSize()?.width ?? 0) < 640)
    await purchases.getByRole('button', { name: 'Filtrar' }).click();
  await choose(page, purchases, 'Categoria', 'Lazer (geral)');
  await expect(purchases.getByText('Nada encontrado')).toBeVisible();
  await choose(page, purchases, 'Categoria', 'Todas as categorias');
  await purchases.getByText('Geladeira').filter({ visible: true }).first().click();

  await page.getByRole('dialog').getByRole('button', { name: 'Duplicar' }).click();
  const value = form.getByLabel('Valor total');
  await expect(value).toHaveValue(/3\.600,00/);
  await value.focus();
  for (let index = 0; index < 6; index += 1) await page.keyboard.press('Backspace');
  await expect(value).toHaveValue('');
  await page.keyboard.type('4250');
  await expect(value).toHaveValue(/42,50/);
  await form.getByRole('button', { name: 'Salvar' }).click();
  await expect(form).toBeHidden();
  await expect(purchases.getByText(/42,50/).filter({ visible: true }).first()).toBeVisible();
});

test('compra recorrente: cadastra pelo formulário de compra, pausa, retoma e encerra (LR010)', async ({
  page,
}) => {
  await createCard(page);
  await page.getByRole('button', { name: 'Nova compra' }).first().click();
  const purchase = page.getByRole('dialog', { name: 'Nova compra no cartão' });
  await purchase.getByLabel('Valor total').fill('3990');
  await purchase.getByRole('textbox', { name: 'Descrição' }).fill('Streaming');
  await purchase.getByRole('switch', { name: 'Compra recorrente' }).click();

  // O que já foi digitado continua no formulário.
  const form = page.getByRole('dialog', { name: 'Nova compra recorrente' });
  await expect(form.getByLabel('Valor de cada cobrança')).toHaveValue(/39,90/);
  await expect(form.getByRole('textbox', { name: 'Descrição' })).toHaveValue('Streaming');
  await expect(form.getByRole('combobox', { name: 'Repete' })).toContainText('Mensal');
  await choose(page, form, 'Categoria', 'Planos e Assinaturas (geral)');
  await choose(page, form, 'Termina', 'Depois de N cobranças');
  await form.getByLabel('Total de cobranças').fill('');
  await form.getByRole('button', { name: 'Salvar' }).click();
  await expect(form.getByText('Informe a quantidade.')).toBeVisible();
  await form.getByLabel('Total de cobranças').fill('6');
  await expectAccessible(page);
  await form.getByRole('button', { name: 'Salvar' }).click();
  await expect(form).toBeHidden();

  await page.getByRole('link', { name: 'Recorrentes' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Recorrentes', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: /Streaming.*Mensal/ }).click();
  const detail = page.getByRole('dialog', { name: 'Streaming' });
  await expect(detail.getByText('Compras lançadas (1)')).toBeVisible();
  await expect(detail.getByText('Depois de 6 cobrança(s)')).toBeVisible();
  await expectAccessible(page);

  await detail.getByRole('button', { name: 'Editar próximas' }).click();
  const edit = page.getByRole('dialog', { name: 'Editar compra recorrente' });
  await edit.getByLabel('Valor de cada cobrança').fill('4490');
  await edit.getByRole('button', { name: 'Salvar' }).click();
  await expect(edit).toBeHidden();
  await page.getByRole('button', { name: /Streaming.*44,90/ }).click();
  await expect(
    detail.getByRole('region', { name: 'Compras lançadas (1)' }).getByText(/39,90/),
  ).toBeVisible();

  await detail.getByRole('button', { name: 'Pausar' }).click();
  await detail.getByRole('button', { name: 'Retomar' }).click();
  await expect(detail.getByRole('button', { name: 'Pausar' })).toBeVisible();
  // A compra lançada leva de volta à recorrência.
  await detail.getByRole('button', { name: /^Ver compra de/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Ver recorrência' }).click();
  await detail.getByRole('button', { name: 'Encerrar' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Encerrar' }).click();
  await expect(detail.getByText('Encerrada', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: 'Encerradas (1)' }).click();
  await expect(page.getByRole('button', { name: /Streaming/ })).toBeVisible();
});

test('cartão: corrige o ciclo na edição ou depois, para as compras antigas (Q-26)', async ({
  page,
}) => {
  await createCard(page, '15', '10');
  const edit = async () => {
    await page.getByRole('button', { name: 'Ações do cartão Cartão Roxo' }).click();
    await page.getByRole('menuitem', { name: 'Editar' }).click();
    return page.getByRole('dialog', { name: 'Editar cartão' });
  };
  let dialog = await edit();
  await expect(dialog.getByText(/Estes dias sempre valeram/)).toHaveCount(0);
  await dialog.getByLabel('Dia de fechamento').fill('5');
  await dialog.getByRole('radio', { name: /Já na fatura atual/ }).click();
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await expect(dialog).toBeHidden();

  dialog = await edit();
  await dialog.getByRole('checkbox', { name: /Estes dias sempre valeram/ }).click();
  await expect(dialog.getByText(/inclusive em faturas fechadas/)).toBeVisible();
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await expect(dialog).toBeHidden();
  dialog = await edit();
  await expect(dialog.getByRole('checkbox', { name: /Estes dias sempre valeram/ })).toHaveCount(0);
  await dialog.getByLabel('Dia de fechamento').fill('8');
  await dialog.getByRole('radio', { name: /Corrigir o cadastro/ }).click();
  await dialog.getByRole('button', { name: 'Salvar' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Melhor dia de compra: dia 8')).toBeVisible();
});

test('categorias: subcategorias recolhem, expandem e a escolha é lembrada', async ({ page }) => {
  await page.goto('/categorias');
  const child = page.getByText('Aluguel', { exact: true });
  const toggle = page.getByRole('button', { name: /subcategorias de Casa e Moradia/ });
  // Primeira página do teste: o servidor de desenvolvimento pode compilar tudo a frio.
  await expect(toggle).toHaveAttribute('aria-expanded', 'false', { timeout: 20_000 });
  await expect(child).toHaveCount(0);
  await toggle.click();
  await expect(child).toBeVisible();
  await page.reload();
  await expect(child).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Expandir todas' }).click();
  await expect(page.getByText('Supermercado', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Recolher todas' }).click();
  await expect(child).toHaveCount(0);
});
