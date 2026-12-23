import type {
  CategoryFact,
  DashboardFactsQueryInput,
  DashboardQueryInput,
  DashboardSummary,
  Evolution,
  EvolutionQueryInput,
  Forecast,
  ForecastQueryInput,
  Upcoming,
  UpcomingQueryInput,
} from '@opelaris/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { financeKey, toQuery } from '@/features/finance/api/finance-api';
import { apiRequest } from '@/lib/http';

/**
 * Sob a chave "finance": qualquer lançamento, pagamento ou compra atualiza o dashboard
 * na hora (RF061 — dados sempre do banco, nada em cache além da sessão de tela).
 */
const keys = {
  summary: (query: object) => [...financeKey, 'dashboard', 'summary', query] as const,
  evolution: (query: object) => [...financeKey, 'dashboard', 'evolution', query] as const,
  forecast: (query: object) => [...financeKey, 'dashboard', 'forecast', query] as const,
  upcoming: (query: object) => [...financeKey, 'dashboard', 'upcoming', query] as const,
  facts: (query: object) => [...financeKey, 'dashboard', 'facts', query] as const,
};

export function useDashboardSummary(query: DashboardQueryInput) {
  return useQuery({
    queryKey: keys.summary(query),
    queryFn: () => apiRequest<DashboardSummary>(`/dashboard/summary${toQuery(query)}`),
    placeholderData: keepPreviousData,
  });
}

export function useEvolution(query: EvolutionQueryInput) {
  return useQuery({
    queryKey: keys.evolution(query),
    queryFn: () => apiRequest<Evolution>(`/dashboard/evolution${toQuery(query)}`),
    placeholderData: keepPreviousData,
  });
}

export function useForecast(query: ForecastQueryInput) {
  return useQuery({
    queryKey: keys.forecast(query),
    queryFn: () => apiRequest<Forecast>(`/dashboard/forecast${toQuery(query)}`),
    placeholderData: keepPreviousData,
  });
}

export function useUpcoming(query: UpcomingQueryInput) {
  return useQuery({
    queryKey: keys.upcoming(query),
    queryFn: () => apiRequest<Upcoming>(`/dashboard/upcoming${toQuery(query)}`),
    placeholderData: keepPreviousData,
  });
}

export function useDashboardFacts(query: DashboardFactsQueryInput | null) {
  return useQuery({
    queryKey: keys.facts(query ?? {}),
    queryFn: () => apiRequest<CategoryFact[]>(`/dashboard/facts${toQuery(query ?? {})}`),
    enabled: query !== null,
  });
}
