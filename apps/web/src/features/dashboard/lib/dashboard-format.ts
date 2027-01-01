import {
  addDays,
  type CategoryAnalysisItem,
  type ForecastPoint,
  type UpcomingItem,
} from '@opelaris/shared';

const dayMonth = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: 'short',
  timeZone: 'UTC',
});

/** "14 dez" (sem ponto). */
export function shortDate(iso: string): string {
  return dayMonth
    .format(new Date(`${iso}T00:00:00Z`))
    .replace('.', '')
    .replace(' de ', ' ');
}

/** Prazo relativo de um vencimento: "Atrasado há 2 dias", "Vence hoje", "Vence em 3 dias". */
export function dueText(dueDate: string, today: string): string {
  const days = Math.round(
    (Date.parse(`${dueDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
  );
  if (days < 0) return days === -1 ? 'Atrasado há 1 dia' : `Atrasado há ${-days} dias`;
  if (days === 0) return 'Vence hoje';
  if (days === 1) return 'Vence amanhã';
  return `Vence em ${days} dias`;
}

/** Avisos do sino (Q-24): atrasados e os que vencem hoje ou amanhã. */
export function urgentItems(items: UpcomingItem[], today: string): UpcomingItem[] {
  const tomorrow = addDays(today, 1);
  return items.filter((item) => item.overdue || item.dueDate <= tomorrow);
}

/**
 * Reduz a série diária da previsão a no máximo `max` pontos para o gráfico, mantendo
 * o primeiro, o último e o ponto mais baixo (o que importa para o usuário ver).
 */
export function samplePoints(points: ForecastPoint[], max = 60): ForecastPoint[] {
  if (points.length <= max) return points;
  const lowest = points.reduce((min, point) =>
    point.balanceCents < min.balanceCents ? point : min,
  );
  const step = (points.length - 1) / (max - 1);
  const picked = new Set<ForecastPoint>([lowest]);
  for (let index = 0; index < max; index += 1) {
    const point = points[Math.round(index * step)];
    if (point) picked.add(point);
  }
  return [...picked].sort((a, b) => a.date.localeCompare(b.date));
}

/** Variação percentual em relação ao período comparado ("+12% vs. novembro"). */
export function compareText(
  current: number,
  previous: number | null,
  label: string,
): string | null {
  if (previous === null) return null;
  if (previous === 0) return current === 0 ? `Igual a ${label}` : `Sem valor em ${label}`;
  const change = Math.round(((current - previous) * 100) / Math.abs(previous));
  if (change === 0) return `Igual a ${label}`;
  return `${change > 0 ? '+' : ''}${change}% vs. ${label}`;
}

/**
 * Valores da rosca (RF053), por categoria principal ou por subcategoria. O que foi lançado
 * direto na principal vira "Nome (geral)", para as fatias somarem sempre o mesmo total.
 */
export function donutValues(
  items: CategoryAnalysisItem[],
  {
    forecast,
    bySubcategory,
    categoryId,
  }: { forecast: boolean; bySubcategory: boolean; categoryId: string | null },
): { id: string; label: string; valueCents: number }[] {
  // "Manutenção" existe em várias principais: o nome repetido leva o da principal junto.
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const { category } of items.flatMap((item) => item.children)) {
    (seen.has(category.name) ? repeated : seen).add(category.name);
  }
  return items.flatMap((item) => {
    const total = forecast ? item.forecastCents : item.realizedCents;
    const direct = forecast ? item.directForecastCents : item.directRealizedCents;
    const root = { id: item.category.id, label: item.category.name, valueCents: total };
    const children = item.children.map((child) => ({
      id: child.category.id,
      label: repeated.has(child.category.name)
        ? `${item.category.name} › ${child.category.name}`
        : child.category.name,
      valueCents: forecast ? child.forecastCents : child.realizedCents,
    }));
    if (categoryId && categoryId !== root.id)
      return children.filter((child) => child.id === categoryId);
    if (!bySubcategory || children.length === 0) return [root];
    return [{ ...root, label: `${root.label} (geral)`, valueCents: direct }, ...children];
  });
}
