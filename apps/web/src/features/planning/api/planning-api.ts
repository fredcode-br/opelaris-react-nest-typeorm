import type {
  Budget,
  BudgetCreateData,
  BudgetMonth,
  BudgetRepeatResult,
  BudgetUpdateData,
  CategoryAnalysis,
  CategoryFact,
  CategoryType,
} from '@opelaris/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/http';
import {
  financeKey,
  id,
  json,
  toQuery,
  useFinanceMutation,
} from '@/features/finance/api/finance-api';

/**
 * Planejamento fica sob a chave "finance": qualquer lançamento, pagamento ou compra
 * invalida os indicadores de limites, metas e gastos.
 */
const keys = {
  budgets: (month: string) => [...financeKey, 'budgets', month] as const,
  analysis: (query: object) => [...financeKey, 'analysis', query] as const,
  entries: (categoryId: string, month: string) =>
    [...financeKey, 'analysis-entries', categoryId, month] as const,
};

export function useBudgetMonth(month: string) {
  return useQuery({
    queryKey: keys.budgets(month),
    queryFn: () => apiRequest<BudgetMonth>(`/budgets${toQuery({ month })}`),
    placeholderData: keepPreviousData,
  });
}

export const useCreateBudget = () =>
  useFinanceMutation((input: BudgetCreateData) =>
    apiRequest<Budget>('/budgets', json('POST', input)),
  );

export const useUpdateBudget = () =>
  useFinanceMutation(({ budgetId, ...input }: BudgetUpdateData & { budgetId: string }) =>
    apiRequest<Budget>(`/budgets/${id(budgetId)}`, json('PUT', input)),
  );

export const useDeleteBudget = () =>
  useFinanceMutation((budgetId: string) =>
    apiRequest<undefined>(`/budgets/${id(budgetId)}`, json('DELETE')),
  );

export const useRepeatBudget = () =>
  useFinanceMutation(({ budgetId, months }: { budgetId: string; months: number }) =>
    apiRequest<BudgetRepeatResult>(`/budgets/${id(budgetId)}/repeat`, json('POST', { months })),
  );

export const useCopyBudgets = () =>
  useFinanceMutation((month: string) =>
    apiRequest<BudgetRepeatResult>('/budgets/copy', json('POST', { month })),
  );

export function useCategoryAnalysis(query: {
  month: string;
  type: CategoryType;
  compareMonth?: string;
}) {
  return useQuery({
    queryKey: keys.analysis(query),
    queryFn: () => apiRequest<CategoryAnalysis>(`/analytics/categories${toQuery(query)}`),
    placeholderData: keepPreviousData,
  });
}

export function useCategoryEntries(categoryId: string | null, month: string) {
  return useQuery({
    queryKey: keys.entries(categoryId ?? '', month),
    queryFn: () =>
      apiRequest<CategoryFact[]>(
        `/analytics/categories/${id(categoryId ?? '')}/entries${toQuery({ month })}`,
      ),
    enabled: Boolean(categoryId),
  });
}
