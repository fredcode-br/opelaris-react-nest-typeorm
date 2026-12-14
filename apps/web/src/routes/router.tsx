import { createBrowserRouter, type RouteObject } from 'react-router';
import { FullScreenLoader } from '@/components/page-loader';

/** Áreas ainda não implementadas: página honesta indicando a etapa de entrega. */
const PENDING_AREAS: { path: string; title: string; description: string; stage: number }[] = [
  {
    path: 'movimentacoes',
    title: 'Movimentações',
    description: 'Receitas, despesas e transferências.',
    stage: 5,
  },
  {
    path: 'contas',
    title: 'Contas',
    description: 'Contas bancárias, carteiras e saldos.',
    stage: 5,
  },
  {
    path: 'cartoes',
    title: 'Cartões',
    description: 'Cartões de crédito, compras e faturas.',
    stage: 6,
  },
  {
    path: 'gastos',
    title: 'Gastos por categoria',
    description: 'Para onde o seu dinheiro está indo.',
    stage: 7,
  },
  {
    path: 'planejamento',
    title: 'Planejamento',
    description: 'Limites de gastos e metas de receita.',
    stage: 7,
  },
];

const appRoutes: RouteObject[] = [
  { index: true, lazy: async () => ({ Component: (await import('@/pages/home-page')).default }) },
  ...PENDING_AREAS.map(({ path, ...props }): RouteObject => ({
    path,
    lazy: async () => {
      const { UnderConstructionPage } = await import('@/pages/under-construction-page');
      return { Component: () => <UnderConstructionPage {...props} /> };
    },
  })),
  {
    path: 'configuracoes',
    lazy: async () => ({ Component: (await import('@/pages/settings-page')).default }),
  },
];

// Galeria do design system: só em desenvolvimento (removida do build de produção).
if (import.meta.env.DEV) {
  appRoutes.push({
    path: 'design',
    lazy: async () => ({ Component: (await import('@/pages/design-gallery-page')).default }),
  });
}

/** Rotas carregadas sob demanda (code splitting por página). */
export const router = createBrowserRouter([
  {
    HydrateFallback: FullScreenLoader,
    children: [
      {
        path: '/',
        lazy: async () => ({ Component: (await import('@/layouts/app-layout')).AppLayout }),
        children: appRoutes,
      },
      {
        path: '*',
        lazy: async () => ({ Component: (await import('@/pages/not-found-page')).default }),
      },
    ],
  },
]);
