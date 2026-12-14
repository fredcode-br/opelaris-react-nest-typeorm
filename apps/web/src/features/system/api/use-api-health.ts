import type { HealthResponse } from '@opelaris/shared';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/http';

export const apiHealthQueryKey = ['system', 'health'] as const;

export function useApiHealth() {
  return useQuery({
    queryKey: apiHealthQueryKey,
    queryFn: () => apiRequest<HealthResponse>('/health'),
    retry: false,
  });
}
