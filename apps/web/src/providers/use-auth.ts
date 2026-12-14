import { useSyncExternalStore } from 'react';
import { type AuthSnapshot, authSession } from '@/lib/auth-session';

/** Estado da sessão (carregando, conectado ou não) e o usuário atual. */
export function useAuth(): AuthSnapshot {
  return useSyncExternalStore(authSession.subscribe, authSession.getSnapshot);
}
