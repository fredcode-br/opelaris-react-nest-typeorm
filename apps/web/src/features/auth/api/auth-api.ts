import type {
  AuthResponse,
  UserProfile,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
} from '@opelaris/shared';
import { useMutation } from '@tanstack/react-query';
import { authSession } from '@/lib/auth-session';
import { apiRequest } from '@/lib/http';

const post = <T>(path: string, body?: unknown) =>
  apiRequest<T>(path, {
    method: 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
  });

export function useLogin() {
  return useMutation({
    mutationFn: (input: LoginInput) => post<AuthResponse>('/auth/login', input),
    onSuccess: (response) => authSession.establish(response),
  });
}

export function useRegister() {
  return useMutation({
    mutationFn: (input: RegisterInput) => post<AuthResponse>('/auth/register', input),
    onSuccess: (response) => authSession.establish(response),
  });
}

export function useLogout() {
  return useMutation({
    mutationFn: () => post<undefined>('/auth/logout'),
    // Mesmo se a API falhar, a sessão local termina (o cookie expira sozinho).
    onSettled: () => authSession.end('logout'),
  });
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: (email: string) => post<undefined>('/auth/forgot-password', { email }),
  });
}

export function useResetPassword() {
  return useMutation({
    mutationFn: (input: ResetPasswordInput) => post<undefined>('/auth/reset-password', input),
  });
}

/** Com sessão ativa, recarrega o perfil (ex.: o link foi aberto no mesmo navegador). */
async function reloadProfile(): Promise<void> {
  if (authSession.getSnapshot().status !== 'authenticated') return;
  // Falha aqui não invalida a confirmação já feita; o perfil se atualiza na próxima sessão.
  const user = await apiRequest<UserProfile>('/users/me').catch(() => null);
  if (user) authSession.updateUser(user);
}

export function useVerifyEmail() {
  return useMutation({
    mutationFn: (token: string) => post<undefined>('/auth/verify-email', { token }),
    onSuccess: reloadProfile,
  });
}

export function useConfirmEmailChange() {
  return useMutation({
    mutationFn: (token: string) => post<undefined>('/auth/confirm-email-change', { token }),
    onSuccess: reloadProfile,
  });
}

export function useResendVerification() {
  return useMutation({ mutationFn: () => post<undefined>('/auth/verify-email/resend') });
}
