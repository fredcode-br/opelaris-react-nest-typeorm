import type { AuthResponse, UserProfile } from '@opelaris/shared';

/**
 * Sessão no navegador. O access token fica SOMENTE em memória (nunca em localStorage);
 * o refresh token fica num cookie HttpOnly que o JavaScript não lê.
 */
export type AuthStatus = 'loading' | 'authenticated' | 'anonymous';
export type EndReason = 'expired' | 'logout' | null;

export interface AuthSnapshot {
  status: AuthStatus;
  user: UserProfile | null;
  /**
   * Por que não há sessão: expirou (avisar o usuário), o usuário saiu, ou nenhuma foi
   * encontrada ao abrir o app (null).
   */
  endReason: EndReason;
}

export const REFRESH_PATH = '/api/v1/auth/refresh';
export const CLIENT_HEADER = { 'X-Opelaris-Client': 'web' } as const;
/** Renova um pouco antes de expirar, para nenhuma requisição usar token vencido. */
const REFRESH_MARGIN_SECONDS = 60;

let accessToken: string | null = null;
let snapshot: AuthSnapshot = { status: 'loading', user: null, endReason: null };
let refreshTimer: ReturnType<typeof setTimeout> | undefined;
let inflightRefresh: Promise<boolean> | null = null;
const listeners = new Set<() => void>();
const channel =
  typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('opelaris-auth');

function emit(next: AuthSnapshot): void {
  snapshot = next;
  for (const listener of listeners) listener();
}

export const authSession = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getSnapshot: (): AuthSnapshot => snapshot,
  getAccessToken: (): string | null => accessToken,

  /** Aplica a resposta de cadastro, login ou renovação. */
  establish(response: AuthResponse): void {
    accessToken = response.accessToken;
    clearTimeout(refreshTimer);
    const delay = Math.max(response.expiresIn - REFRESH_MARGIN_SECONDS, 10) * 1000;
    refreshTimer = setTimeout(() => void authSession.refresh(), delay);
    emit({ status: 'authenticated', user: response.user, endReason: null });
  },

  updateUser(user: UserProfile): void {
    if (snapshot.status === 'authenticated') emit({ ...snapshot, user });
  },

  /** Encerra a sessão local. `broadcast` avisa as outras abas (logout em todas). */
  end(reason: EndReason, broadcast = true): void {
    accessToken = null;
    clearTimeout(refreshTimer);
    emit({ status: 'anonymous', user: null, endReason: reason });
    if (broadcast) channel?.postMessage({ type: 'ended' });
  },

  /**
   * Troca o refresh token por um novo access token. Uma renovação por vez, mesmo entre
   * abas (Web Locks): o servidor gira o token a cada uso e trataria duas renovações
   * simultâneas com o mesmo token como roubo.
   */
  refresh(): Promise<boolean> {
    inflightRefresh ??= runExclusive(requestRefresh).finally(() => {
      inflightRefresh = null;
    });
    return inflightRefresh;
  },
};

channel?.addEventListener('message', (event: MessageEvent<{ type?: string }>) => {
  if (event.data.type === 'ended' && snapshot.status === 'authenticated')
    authSession.end('logout', false);
});

async function runExclusive(task: () => Promise<boolean>): Promise<boolean> {
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  if (!locks) return task();
  return locks.request('opelaris-auth-refresh', task);
}

async function requestRefresh(): Promise<boolean> {
  try {
    const response = await fetch(REFRESH_PATH, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { Accept: 'application/json', ...CLIENT_HEADER },
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        authSession.end(snapshot.status === 'authenticated' ? 'expired' : null, false);
      } else if (snapshot.status === 'loading') {
        // Servidor indisponível no carregamento: trata como não autenticado (a tela de entrada informa).
        authSession.end(null, false);
      }
      return false;
    }
    authSession.establish((await response.json()) as AuthResponse);
    return true;
  } catch {
    if (snapshot.status === 'loading') authSession.end(null, false);
    return false;
  }
}
