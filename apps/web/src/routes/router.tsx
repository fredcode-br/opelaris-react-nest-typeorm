import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';
import { FullScreenLoader } from '@/components/page-loader';
import { RedirectIfAuthenticated, RequireAuth } from './guards';

/** Áreas ainda não implementadas: página honesta indicando a etapa de entrega. */
const PENDING_AREAS: { path: string; title: string; description: string; stage: number }[] = [];

const appRoutes: RouteObject[] = [
  {
    index: true,
    lazy: async () => ({
      Component: (await import('@/features/dashboard/pages/dashboard-page')).default,
    }),
  },
  {
    path: 'movimentacoes',
    lazy: async () => ({
      Component: (await import('@/features/finance/pages/transactions-page')).default,
    }),
  },
  {
    path: 'contas',
    lazy: async () => ({
      Component: (await import('@/features/finance/pages/accounts-page')).default,
    }),
  },
  {
    path: 'contas/:accountId',
    lazy: async () => ({
      Component: (await import('@/features/finance/pages/account-statement-page')).default,
    }),
  },
  {
    path: 'cartoes',
    lazy: async () => ({
      Component: (await import('@/features/finance/pages/cards-page')).default,
    }),
  },
  {
    // Endereço antigo, de quando só havia recorrência no cartão.
    path: 'cartoes/recorrentes',
    element: <Navigate to="/recorrentes" replace />,
  },
  {
    path: 'recorrentes',
    lazy: async () => ({
      Component: (await import('@/features/finance/pages/recurrences-page')).default,
    }),
  },
  {
    path: 'cartoes/:cardId',
    lazy: async () => ({
      Component: (await import('@/features/finance/pages/card-detail-page')).default,
    }),
  },
  {
    path: 'categorias',
    lazy: async () => ({
      Component: (await import('@/features/finance/pages/categories-page')).default,
    }),
  },
  {
    path: 'pessoas',
    lazy: async () => ({
      Component: (await import('@/features/finance/pages/people-page')).default,
    }),
  },
  {
    path: 'gastos',
    lazy: async () => ({
      Component: (await import('@/features/planning/pages/spending-page')).default,
    }),
  },
  {
    path: 'planejamento',
    lazy: async () => ({
      Component: (await import('@/features/planning/pages/planning-page')).default,
    }),
  },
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

// Galeria do design system: só em desenvolvimento e nos testes E2E (removida da produção).
if (import.meta.env.DEV || import.meta.env.MODE === 'e2e') {
  appRoutes.push({
    path: 'design',
    lazy: async () => ({ Component: (await import('@/pages/design-gallery-page')).default }),
  });
}

const page = (load: () => Promise<{ default: React.ComponentType }>) => async () => ({
  Component: (await load()).default,
});
const authLayout = async () => ({ Component: (await import('@/layouts/auth-layout')).AuthLayout });

/** Rotas carregadas sob demanda (code splitting por página). */
export const router = createBrowserRouter([
  {
    HydrateFallback: FullScreenLoader,
    children: [
      {
        // Só para quem não está conectado.
        Component: RedirectIfAuthenticated,
        children: [
          {
            lazy: authLayout,
            children: [
              { path: 'entrar', lazy: page(() => import('@/features/auth/pages/login-page')) },
              { path: 'cadastro', lazy: page(() => import('@/features/auth/pages/register-page')) },
              {
                path: 'esqueci-senha',
                lazy: page(() => import('@/features/auth/pages/forgot-password-page')),
              },
            ],
          },
        ],
      },
      {
        // Abertas a todos (links de e-mail e documentos legais).
        lazy: authLayout,
        children: [
          {
            path: 'redefinir-senha',
            lazy: page(() => import('@/features/auth/pages/reset-password-page')),
          },
          {
            path: 'confirmar-email',
            lazy: page(() => import('@/features/auth/pages/confirm-email-page')),
          },
          {
            path: 'confirmar-novo-email',
            lazy: page(() => import('@/features/auth/pages/confirm-new-email-page')),
          },
          { path: 'privacidade', lazy: page(() => import('@/features/legal/pages/privacy-page')) },
          { path: 'termos', lazy: page(() => import('@/features/legal/pages/terms-page')) },
        ],
      },
      {
        Component: RequireAuth,
        children: [
          {
            path: '/',
            lazy: async () => ({ Component: (await import('@/layouts/app-layout')).AppLayout }),
            children: appRoutes,
          },
        ],
      },
      {
        path: '*',
        lazy: async () => ({ Component: (await import('@/pages/not-found-page')).default }),
      },
    ],
  },
]);
