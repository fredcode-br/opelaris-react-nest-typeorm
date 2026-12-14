import type {
  ChangeEmailInput,
  ChangePasswordInput,
  DeleteAccountInput,
  SessionInfo,
  UpdateProfileInput,
  UserProfile,
} from '@opelaris/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { authSession } from '@/lib/auth-session';
import { apiRequest } from '@/lib/http';
import { useAuth } from '@/providers/use-auth';

export const sessionsQueryKey = ['account', 'sessions'] as const;
export const avatarQueryKey = ['account', 'avatar'] as const;

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});

/** Mutação que devolve o perfil atualizado e o aplica à sessão. */
function useProfileMutation<TInput>(request: (input: TInput) => Promise<UserProfile>) {
  return useMutation({ mutationFn: request, onSuccess: (user) => authSession.updateUser(user) });
}

export function useUpdateProfile() {
  return useProfileMutation((input: UpdateProfileInput) =>
    apiRequest<UserProfile>('/users/me', json('PATCH', input)),
  );
}

export function useRequestEmailChange() {
  return useProfileMutation((input: ChangeEmailInput) =>
    apiRequest<UserProfile>('/users/me/email-change', json('POST', input)),
  );
}

export function useCancelEmailChange() {
  return useProfileMutation(() =>
    apiRequest<UserProfile>('/users/me/email-change', json('DELETE')),
  );
}

export function useChangePassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ChangePasswordInput) =>
      apiRequest<undefined>('/users/me/password', json('POST', input)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: sessionsQueryKey }),
  });
}

export function useUploadAvatar() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => {
      const body = new FormData();
      body.append('file', file);
      return apiRequest<UserProfile>('/users/me/avatar', { method: 'PUT', body });
    },
    onSuccess: async (user) => {
      await queryClient.invalidateQueries({ queryKey: avatarQueryKey });
      authSession.updateUser(user);
    },
  });
}

export function useRemoveAvatar() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiRequest<UserProfile>('/users/me/avatar', json('DELETE')),
    onSuccess: (user) => {
      queryClient.removeQueries({ queryKey: avatarQueryKey });
      authSession.updateUser(user);
    },
  });
}

/** Foto de perfil: baixada com autenticação e exibida por URL local temporária. */
export function useAvatarUrl(): string | null {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: [...avatarQueryKey, user?.id],
    queryFn: () => apiRequest<Blob>('/users/me/avatar', { responseType: 'blob' }),
    enabled: Boolean(user?.hasAvatar),
    staleTime: Number.POSITIVE_INFINITY,
  });
  const blob = user?.hasAvatar ? query.data : undefined;
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : null), [blob]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  return url;
}

export function useSessions() {
  return useQuery({
    queryKey: sessionsQueryKey,
    queryFn: () => apiRequest<SessionInfo[]>('/sessions'),
  });
}

export function useRevokeSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<undefined>(`/sessions/${encodeURIComponent(id)}`, json('DELETE')),
    onSettled: () => queryClient.invalidateQueries({ queryKey: sessionsQueryKey }),
  });
}

export function useRevokeOtherSessions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiRequest<undefined>('/sessions', json('DELETE')),
    onSettled: () => queryClient.invalidateQueries({ queryKey: sessionsQueryKey }),
  });
}

export function useDeleteAccount() {
  return useMutation({
    mutationFn: (input: DeleteAccountInput) =>
      apiRequest<undefined>('/users/me', json('DELETE', input)),
    onSuccess: () => authSession.end('logout'),
  });
}
