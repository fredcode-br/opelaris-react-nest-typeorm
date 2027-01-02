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
