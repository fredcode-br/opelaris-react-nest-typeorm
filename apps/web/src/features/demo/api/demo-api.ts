import type { AuthResponse } from '@opelaris/shared';
import { useMutation } from '@tanstack/react-query';
import { authSession } from '@/lib/auth-session';
import { apiRequest } from '@/lib/http';

/** Cria a demonstração (RF131) e entra nela, sem cadastro. */
export function useStartDemo() {
  return useMutation({
    mutationFn: () => apiRequest<AuthResponse>('/auth/demo', { method: 'POST' }),
    onSuccess: (response) => authSession.establish(response),
  });
}

/** Sai da demonstração: a API apaga todos os dados dela na hora (Q-25). */
export function useEndDemo() {
  return useMutation({
    mutationFn: () => apiRequest<undefined>('/auth/demo/end', { method: 'POST' }),
    onSuccess: () => authSession.end('logout'),
  });
}
