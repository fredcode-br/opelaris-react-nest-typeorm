import type { AuthResponse, UserProfile } from '@opelaris/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router';
import { TooltipProvider } from '@/components/ui/tooltip';
import { authSession } from '@/lib/auth-session';
import { ThemeProvider } from '@/providers/theme-provider';

export const TEST_USER: UserProfile = {
  id: '6f1c2b1e-0000-4000-8000-000000000001',
  fullName: 'Ana Souza',
  email: 'ana@exemplo.com',
  phone: '+5511987654321',
  emailVerified: true,
  pendingEmail: null,
  hasAvatar: false,
  timezone: 'America/Sao_Paulo',
  createdAt: '2026-12-14T12:00:00.000Z',
  isDemo: false,
  demoExpiresAt: null,
};

/** Simula uma sessão ativa (sem rede). */
export function signInForTest(user: Partial<UserProfile> = {}): void {
  const response: AuthResponse = {
    accessToken: 'token-de-teste',
    expiresIn: 900,
    user: { ...TEST_USER, ...user },
  };
  authSession.establish(response);
}

export function signOutForTest(): void {
  authSession.end(null, false);
}

interface RenderOptions {
  route?: string;
  /** Rotas extras (ex.: destino de um redirecionamento). */
  routes?: RouteObject[];
}

/** Renderiza com tema, cache de dados, tooltips e um roteador em memória. */
export function renderWithProviders(
  ui: ReactElement,
  { route = '/', routes = [] }: RenderOptions = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter([...routes, { path: '*', element: ui }], {
    initialEntries: [route],
  });
  const result = render(
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
  return { ...result, router, queryClient };
}
