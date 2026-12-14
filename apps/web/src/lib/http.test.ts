import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest } from './http';

function mockFetch(response: Response | Error) {
  const fn = vi.fn(() =>
    response instanceof Error ? Promise.reject(response) : Promise.resolve(response),
  );
  vi.stubGlobal('fetch', fn);
  return fn;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('apiRequest', () => {
  it('usa o prefixo /api/v1 e devolve o JSON da resposta', async () => {
    const fetchMock = mockFetch(json({ status: 'ok' }));
    await expect(apiRequest('/health')).resolves.toEqual({ status: 'ok' });
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/health', expect.anything());
  });

  it('envia Content-Type JSON quando há corpo', async () => {
    const fetchMock = mockFetch(json({}));
    await apiRequest('/x', { method: 'POST', body: '{}' });
    const init = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(new Headers(init[1].headers).get('Content-Type')).toBe('application/json');
  });

  it('converte o erro padronizado da API em ApiError com a mensagem do backend', async () => {
    mockFetch(
      json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Alguns dados estão inválidos.',
            details: [{ path: 'amountCents', message: 'Informe um valor.' }],
          },
        },
        400,
      ),
    );
    const error = await apiRequest('/x').catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Alguns dados estão inválidos.',
      details: [{ path: 'amountCents', message: 'Informe um valor.' }],
    });
  });

  it('trata falhas de rede com uma mensagem orientativa', async () => {
    mockFetch(new TypeError('Failed to fetch'));
    await expect(apiRequest('/health')).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });
  });

  it('trata respostas de erro fora do padrão', async () => {
    mockFetch(new Response('<html>Erro</html>', { status: 500 }));
    await expect(apiRequest('/health')).rejects.toMatchObject({
      status: 500,
      code: 'UNKNOWN_ERROR',
    });
  });

  it('trata gateway sem resposta da API como servidor indisponível', async () => {
    mockFetch(new Response('<html>Bad Gateway</html>', { status: 502 }));
    await expect(apiRequest('/health')).rejects.toMatchObject({
      status: 502,
      code: 'SERVICE_UNAVAILABLE',
      message: expect.stringContaining('indisponível') as unknown,
    });
  });
});
