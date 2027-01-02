import { expect, test } from './support/fixtures';

test('os detalhes da fatia ficam por cima do total no centro da rosca', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'depende de mouse');

  await page.goto('/design');
  const donut = page.getByRole('region', { name: 'Gastos por categoria' });
  const chart = donut.locator('.recharts-wrapper');
  await chart.scrollIntoViewIfNeeded();
  const box = await chart.boundingBox();
  if (!box) throw new Error('gráfico sem área visível');
  // Lado esquerdo do anel: os detalhes abrem sobre o centro.
  await page.mouse.move(box.x + 14, box.y + box.height / 2);
  await page.mouse.move(box.x + 16, box.y + box.height / 2);

  const details = chart.locator('.recharts-tooltip-wrapper');
  await expect(details).toContainText('R$');
  const covered = await donut.evaluate((region) => {
    const tooltip = region.querySelector<HTMLElement>('.recharts-tooltip-wrapper');
    const label = [...region.querySelectorAll('span')].find((el) => el.textContent === 'Total');
    const total = label?.parentElement;
    if (!tooltip || !total) throw new Error('detalhes ou total ausentes');
    // Os dois ignoram o mouse; só assim `elementFromPoint` diz qual está na frente.
    tooltip.style.pointerEvents = 'auto';
    total.style.pointerEvents = 'auto';
    const a = tooltip.getBoundingClientRect();
    const b = total.getBoundingClientRect();
    const x = (Math.max(a.left, b.left) + Math.min(a.right, b.right)) / 2;
    const y = (Math.max(a.top, b.top) + Math.min(a.bottom, b.bottom)) / 2;
    return !tooltip.contains(document.elementFromPoint(x, y));
  });
  expect(covered).toBe(false);
});

test('"Outras" abre as categorias reunidas, e cada uma mostra os seus gastos (Q-46)', async ({
  page,
  user,
}) => {
  const login = await page.request.post('/api/v1/auth/login', {
    data: { email: user.email, password: user.password },
  });
  const { accessToken } = (await login.json()) as { accessToken: string };
  const headers = { Authorization: `Bearer ${accessToken}` };
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

  const account = await page.request.post('/api/v1/accounts', {
    headers,
    data: {
      name: 'Conta Corrente',
      type: 'checking',
      initialBalanceCents: 500_000,
      initialBalanceDate: today,
      color: 'blue',
      icon: 'landmark',
    },
  });
  expect(account.status(), await account.text()).toBe(201);
  const { id: accountId } = (await account.json()) as { id: string };
  const list = await page.request.get('/api/v1/categories', { headers });
  const categories = (
    (await list.json()) as { id: string; name: string; type: string; parentId: string | null }[]
  )
    .filter((item) => item.type === 'expense' && !item.parentId)
    .slice(0, 9);
  expect(categories).toHaveLength(9);
  // Da maior (R$ 90) para a menor (R$ 10): as duas últimas ficam em "Outras".
  for (const [index, category] of categories.entries()) {
    const created = await page.request.post('/api/v1/transactions', {
      headers,
      data: {
        type: 'expense',
        accountId,
        categoryId: category.id,
        description: `Gasto ${index + 1}`,
        amountCents: (9 - index) * 1_000,
        date: today,
        dueDate: today,
        settledOn: today,
      },
    });
    expect(created.status(), await created.text()).toBe(201);
  }
  const names = categories.slice(-2).map((item) => item.name);

  for (const [url, title] of [
    ['/', 'Gastos por categoria'],
    ['/gastos', 'Gastos realizados'],
  ] as const) {
    await page.goto(url);
    const chart = page.getByRole('region', { name: title });
    const other = chart.getByRole('button', { name: /^Outras \(2\)/ });
    const grouped = chart.getByRole('list', { name: `${title}: categorias reunidas em Outras` });
    await expect(other).toContainText(/R\$\s30,00/);
    await expect(grouped).toHaveCount(0);
    await other.click();
    await expect(grouped.getByRole('button')).toHaveText([
      new RegExp(`${names[0]}.*R\\$\\s20,00`),
      new RegExp(`${names[1]}.*R\\$\\s10,00`),
    ]);

    await grouped.getByRole('button').last().click();
    const entries = page.getByRole('dialog', { name: names[1] });
    await expect(entries.getByText('Gasto 9')).toBeVisible();
    await expect(entries.getByText('Gasto 8')).toHaveCount(0);

    // Ao fechar, a lista continua aberta para ver a próxima.
    await page.keyboard.press('Escape');
    await expect(entries).toBeHidden();
    await expect(grouped).toBeVisible();
    await other.click();
    await expect(grouped).toHaveCount(0);
  }
});
