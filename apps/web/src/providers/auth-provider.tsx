import { useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useEffect } from 'react';
import { authSession } from '@/lib/auth-session';

let bootstrapped = false;

/**
 * Restaura a sessão ao abrir o app (o refresh token está num cookie HttpOnly) e limpa o
 * cache de dados quando ela termina, para nada de uma conta aparecer em outra.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!bootstrapped) {
      bootstrapped = true;
      void authSession.refresh();
    }
    return authSession.subscribe(() => {
      if (authSession.getSnapshot().status === 'anonymous') queryClient.clear();
    });
  }, [queryClient]);

  return children;
}
