import type { HealthResponse } from '@jobradar/shared';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../api/client';

export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: () => apiFetch<HealthResponse>('/health'),
    refetchInterval: 15_000,
    retry: 1,
  });
}
