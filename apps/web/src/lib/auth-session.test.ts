import type { AuthResponse } from '@opelaris/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { signInForTest, signOutForTest, TEST_USER } from '@/test/render';
import { authSession } from './auth-session';
import { apiRequest } from './http';
import { safeRedirect } from './safe-redirect';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const refreshed: AuthResponse = { accessToken: 'novo-token', expiresIn: 900, user: TEST_USER };

afterEach(() => {
  signOutForTest();
  vi.unstubAllGlobals();
});

describe('sessão no navegador', () => {
  it('envia o access token e, se expirou, renova uma vez e repete a requisição', async () => {
    signInForTest();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ error: { code: 'SESSION_INVALID', message: 'x' } }, 401))
      .mockResolvedValueOnce(json(refreshed))
      .mockResolvedValueOnce(json({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiRequest('/users/me')).resolves.toEqual({ ok: true });

    const calls = fetchMock.mock.calls as [string, RequestInit][];
    expect(calls.map(([url]) => url)).toEqual([
      '/api/v1/users/me',
      '/api/v1/auth/refresh',
      '/api/v1/users/me',
    ]);
    expect(new Headers(calls[0]?.[1].headers).get('Authorization')).toBe('Bearer token-de-teste');
    expect(new Headers(calls[1]?.[1].headers).get('X-Opelaris-Client')).toBe('web');
    expect(new Headers(calls[2]?.[1].headers).get('Authorization')).toBe('Bearer novo-token');
  });

  it('renovações simultâneas viram uma só (o servidor gira o token a cada uso)', async () => {
    signInForTest();
    const fetchMock = vi.fn().mockResolvedValue(json(refreshed));
    vi.stubGlobal('fetch', fetchMock);
    const results = await Promise.all([
      authSession.refresh(),
      authSession.refresh(),
      authSession.refresh(),
    ]);
    expect(results).toEqual([true, true, true]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('quando a renovação é recusada, encerra a sessão como expirada', async () => {
    signInForTest();
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          json({ error: { code: 'SESSION_INVALID', message: 'Sua sessão expirou.' } }, 401),
        )
        .mockResolvedValueOnce(
          json({ error: { code: 'SESSION_INVALID', message: 'Sua sessão expirou.' } }, 401),
        ),
    );
    await expect(apiRequest('/users/me')).rejects.toMatchObject({ status: 401 });
    expect(authSession.getSnapshot()).toMatchObject({ status: 'anonymous', endReason: 'expired' });
    expect(authSession.getAccessToken()).toBeNull();
  });

  it('o token nunca é gravado no armazenamento do navegador', () => {
    signInForTest();
    expect(JSON.stringify({ ...localStorage })).not.toContain('token-de-teste');
    expect(JSON.stringify({ ...sessionStorage })).not.toContain('token-de-teste');
  });
});

describe('safeRedirect', () => {
  it.each([
    ['/configuracoes', '/configuracoes'],
    ['/contas?x=1', '/contas?x=1'],
    [null, '/'],
    ['https://site-malicioso.example', '/'],
    ['//site-malicioso.example', '/'],
    ['/\\site-malicioso.example', '/'],
  ])('%s → %s', (input, expected) => {
    expect(safeRedirect(input)).toBe(expected);
  });
});
