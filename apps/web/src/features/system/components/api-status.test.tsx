import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiStatus } from './api-status';

function renderWithQuery() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ApiStatus />
    </QueryClientProvider>,
  );
}

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('ApiStatus', () => {
  it('mostra que tudo está funcionando quando a API responde', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          jsonResponse({ status: 'ok', database: 'up', timestamp: '2026-12-14T12:00:00.000Z' }),
        ),
      ),
    );
    renderWithQuery();
    expect(screen.getByText('Verificando a conexão…')).toBeInTheDocument();
    expect(await screen.findByText('Tudo funcionando')).toBeInTheDocument();
  });

  it('mostra a mensagem da API e permite tentar novamente', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        jsonResponse(
          {
            error: {
              code: 'SERVICE_UNAVAILABLE',
              message: 'Serviço temporariamente indisponível.',
            },
          },
          503,
        ),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    renderWithQuery();

    expect(await screen.findByText('Servidor indisponível')).toBeInTheDocument();
    expect(screen.getByText('Serviço temporariamente indisponível.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
