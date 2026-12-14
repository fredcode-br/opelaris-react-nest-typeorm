import { createBrowserRouter } from 'react-router';
import { PageLoader } from '@/components/page-loader';

/** Rotas carregadas sob demanda (code splitting por página). */
export const router = createBrowserRouter([
  {
    HydrateFallback: PageLoader,
    children: [
      {
        path: '/',
        lazy: async () => ({ Component: (await import('@/pages/home-page')).default }),
      },
      {
        path: '*',
        lazy: async () => ({ Component: (await import('@/pages/not-found-page')).default }),
      },
    ],
  },
]);
