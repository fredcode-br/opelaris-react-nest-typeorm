import { screen } from '@testing-library/react';
import { useLocation } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { authSession } from '@/lib/auth-session';
import { renderWithProviders, signInForTest, signOutForTest } from '@/test/render';
import { RequireAuth } from './guards';

function Where() {
  const location = useLocation();
  return <p>Tela de entrada: {location.search}</p>;
}

const routes = [
  { element: <RequireAuth />, children: [{ path: '/contas', element: <h1>Contas</h1> }] },
  { path: '/entrar', element: <Where /> },
];

afterEach(() => signOutForTest());

describe('RequireAuth', () => {
  it('sem sessão, leva à entrada guardando o destino', async () => {
    signOutForTest();
    renderWithProviders(<div />, { route: '/contas?mes=2026-12', routes });
    expect(
      await screen.findByText('Tela de entrada: ?redirect=%2Fcontas%3Fmes%3D2026-12'),
    ).toBeInTheDocument();
  });

  it('depois de "Sair", não guarda o destino anterior', async () => {
    authSession.end('logout', false);
    renderWithProviders(<div />, { route: '/contas', routes });
    expect(await screen.findByText(/^Tela de entrada:\s*$/)).toBeInTheDocument();
  });

  it('com sessão, mostra a página', async () => {
    signInForTest();
    renderWithProviders(<div />, { route: '/contas', routes });
    expect(await screen.findByRole('heading', { name: 'Contas' })).toBeInTheDocument();
  });
});
