import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { authSession } from '@/lib/auth-session';
import { RedirectIfAuthenticated } from '@/routes/guards';
import { renderWithProviders, signOutForTest, TEST_USER } from '@/test/render';
import LoginPage from './login-page';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function renderLogin(route = '/entrar') {
  signOutForTest();
  return renderWithProviders(<div />, {
    route,
    routes: [
      {
        element: <RedirectIfAuthenticated />,
        children: [{ path: '/entrar', element: <LoginPage /> }],
      },
      { path: '/configuracoes', element: <h1>Configurações</h1> },
      { path: '/', element: <h1>Início</h1> },
    ],
  });
}

afterEach(() => {
  signOutForTest();
  vi.unstubAllGlobals();
});

describe('Tela de entrada', () => {
  it('valida os campos antes de enviar', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderLogin();
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Informe o e-mail.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('mostra a mensagem da API quando as credenciais estão erradas', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          json(
            { error: { code: 'INVALID_CREDENTIALS', message: 'E-mail ou senha incorretos.' } },
            401,
          ),
        ),
    );
    renderLogin();
    await userEvent.type(screen.getByLabelText(/E-mail/), 'ana@exemplo.com');
    await userEvent.type(screen.getByLabelText(/^Senha/), 'senha errada');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos.');
    expect(screen.getByLabelText(/^Senha/)).toHaveValue('');
  });

  it('entra e volta para a página pedida (?redirect=)', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(json({ accessToken: 'abc', expiresIn: 900, user: TEST_USER }));
    vi.stubGlobal('fetch', fetchMock);
    renderLogin('/entrar?redirect=%2Fconfiguracoes');
    await userEvent.type(screen.getByLabelText(/E-mail/), 'ANA@exemplo.com ');
    await userEvent.type(screen.getByLabelText(/^Senha/), 'senha forte');
    await userEvent.click(screen.getByLabelText('Manter conectado'));
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('heading', { name: 'Configurações' })).toBeInTheDocument();
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      email: 'ana@exemplo.com',
      password: 'senha forte',
      rememberMe: true,
    });
    await waitFor(() => expect(authSession.getSnapshot().status).toBe('authenticated'));
  });

  it('avisa quando a sessão anterior expirou', () => {
    renderLogin();
    authSession.end('expired', false);
    return expect(screen.findByText(/Sua sessão expirou/)).resolves.toBeInTheDocument();
  });
});
