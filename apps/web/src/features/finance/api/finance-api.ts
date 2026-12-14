import type {
  Account,
  AccountCreateData,
  AccountList,
  AccountUpdateData,
  AdjustmentCreateData,
  Category,
  CategoryCreateData,
  CategoryUpdateData,
  HistoryEvent,
  SettlementCreateInput,
  Statement,
  StatementQuery,
  TransactionCreateData,
  TransactionDetail,
  TransactionList,
  TransactionListQueryInput,
  TransactionUpdateData,
  Transfer,
  TransferCreateData,
  TransferList,
  TransferListQuery,
  TransferUpdateData,
} from '@opelaris/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/http';

/** Tudo do núcleo financeiro fica sob esta chave: qualquer alteração recarrega saldos e listas. */
export const financeKey = ['finance'] as const;
const keys = {
  accounts: [...financeKey, 'accounts'] as const,
  account: (id: string) => [...financeKey, 'accounts', id] as const,
  statement: (id: string, query: Partial<StatementQuery>) =>
    [...financeKey, 'statement', id, query] as const,
  categories: [...financeKey, 'categories'] as const,
  transactions: (query: TransactionListQueryInput) =>
    [...financeKey, 'transactions', query] as const,
  transaction: (id: string) => [...financeKey, 'transaction', id] as const,
  transfers: (query: Partial<TransferListQuery>) => [...financeKey, 'transfers', query] as const,
  transfer: (id: string) => [...financeKey, 'transfer', id] as const,
  history: (kind: HistoryKind, id: string) => [...financeKey, 'history', kind, id] as const,
};

export type HistoryKind = 'accounts' | 'categories' | 'transactions' | 'transfers';

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});

/** Query string sem campos vazios. */
function toQuery(params: object): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

const id = (value: string) => encodeURIComponent(value);

/** Mutação que invalida todo o núcleo financeiro ao concluir. */
function useFinanceMutation<TInput, TOutput>(request: (input: TInput) => Promise<TOutput>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: financeKey }),
  });
}

// ---------- Contas ----------

export function useAccounts() {
  return useQuery({ queryKey: keys.accounts, queryFn: () => apiRequest<AccountList>('/accounts') });
}

export function useAccount(accountId: string) {
  return useQuery({
    queryKey: keys.account(accountId),
    queryFn: () => apiRequest<Account>(`/accounts/${id(accountId)}`),
  });
}

export function useStatement(accountId: string, query: Partial<StatementQuery>) {
  return useQuery({
    queryKey: keys.statement(accountId, query),
    queryFn: () => apiRequest<Statement>(`/accounts/${id(accountId)}/statement${toQuery(query)}`),
    placeholderData: keepPreviousData,
  });
}

export const useCreateAccount = () =>
  useFinanceMutation((input: AccountCreateData) =>
    apiRequest<Account>('/accounts', json('POST', input)),
  );

export const useUpdateAccount = () =>
  useFinanceMutation(({ accountId, ...input }: AccountUpdateData & { accountId: string }) =>
    apiRequest<Account>(`/accounts/${id(accountId)}`, json('PATCH', input)),
  );

export const useArchiveAccount = () =>
  useFinanceMutation(({ accountId, archived }: { accountId: string; archived: boolean }) =>
    apiRequest<Account>(
      `/accounts/${id(accountId)}/${archived ? 'archive' : 'unarchive'}`,
      json('POST'),
    ),
  );

export const useDeleteAccount = () =>
  useFinanceMutation((accountId: string) =>
    apiRequest<undefined>(`/accounts/${id(accountId)}`, json('DELETE')),
  );

export const useAdjustAccount = () =>
  useFinanceMutation(({ accountId, ...input }: AdjustmentCreateData & { accountId: string }) =>
    apiRequest<Account>(`/accounts/${id(accountId)}/adjustments`, json('POST', input)),
  );

// ---------- Categorias ----------

export function useCategories() {
  return useQuery({
    queryKey: keys.categories,
    queryFn: () => apiRequest<Category[]>('/categories'),
    staleTime: 60_000,
  });
}

export const useCreateCategory = () =>
  useFinanceMutation((input: CategoryCreateData) =>
    apiRequest<Category>('/categories', json('POST', input)),
  );

export const useUpdateCategory = () =>
  useFinanceMutation(({ categoryId, ...input }: CategoryUpdateData & { categoryId: string }) =>
    apiRequest<Category>(`/categories/${id(categoryId)}`, json('PUT', input)),
  );

export const useArchiveCategory = () =>
  useFinanceMutation(({ categoryId, archived }: { categoryId: string; archived: boolean }) =>
    apiRequest<Category>(
      `/categories/${id(categoryId)}/${archived ? 'archive' : 'unarchive'}`,
      json('POST'),
    ),
  );

export const useDeleteCategory = () =>
  useFinanceMutation(
    ({ categoryId, reassignToId }: { categoryId: string; reassignToId: string | null }) =>
      apiRequest<undefined>(`/categories/${id(categoryId)}/delete`, json('POST', { reassignToId })),
  );

// ---------- Receitas e despesas ----------

export function useTransactions(query: TransactionListQueryInput) {
  return useQuery({
    queryKey: keys.transactions(query),
    queryFn: () => apiRequest<TransactionList>(`/transactions${toQuery(query)}`),
    placeholderData: keepPreviousData,
  });
}

export function useTransaction(transactionId: string | null) {
  return useQuery({
    queryKey: keys.transaction(transactionId ?? ''),
    queryFn: () => apiRequest<TransactionDetail>(`/transactions/${id(transactionId ?? '')}`),
    enabled: Boolean(transactionId),
  });
}

export const useCreateTransaction = () =>
  useFinanceMutation((input: TransactionCreateData) =>
    apiRequest<TransactionDetail>('/transactions', json('POST', input)),
  );

export const useUpdateTransaction = () =>
  useFinanceMutation(
    ({ transactionId, ...input }: TransactionUpdateData & { transactionId: string }) =>
      apiRequest<TransactionDetail>(`/transactions/${id(transactionId)}`, json('PUT', input)),
  );

export const useSettleTransaction = () =>
  useFinanceMutation(
    ({ transactionId, ...input }: SettlementCreateInput & { transactionId: string }) =>
      apiRequest<TransactionDetail>(
        `/transactions/${id(transactionId)}/settlements`,
        json('POST', input),
      ),
  );

export const useReverseSettlement = () =>
  useFinanceMutation(
    ({ transactionId, settlementId }: { transactionId: string; settlementId: string }) =>
      apiRequest<TransactionDetail>(
        `/transactions/${id(transactionId)}/settlements/${id(settlementId)}/reverse`,
        json('POST'),
      ),
  );

export const useCancelTransaction = () =>
  useFinanceMutation((transactionId: string) =>
    apiRequest<TransactionDetail>(`/transactions/${id(transactionId)}/cancel`, json('POST')),
  );

export const useDeleteTransaction = () =>
  useFinanceMutation((transactionId: string) =>
    apiRequest<undefined>(`/transactions/${id(transactionId)}`, json('DELETE')),
  );

// ---------- Transferências ----------

export function useTransfers(query: Partial<TransferListQuery>) {
  return useQuery({
    queryKey: keys.transfers(query),
    queryFn: () => apiRequest<TransferList>(`/transfers${toQuery(query)}`),
    placeholderData: keepPreviousData,
  });
}

export function useTransfer(transferId: string | null) {
  return useQuery({
    queryKey: keys.transfer(transferId ?? ''),
    queryFn: () => apiRequest<Transfer>(`/transfers/${id(transferId ?? '')}`),
    enabled: Boolean(transferId),
  });
}

export const useCreateTransfer = () =>
  useFinanceMutation((input: TransferCreateData) =>
    apiRequest<Transfer>('/transfers', json('POST', input)),
  );

export const useUpdateTransfer = () =>
  useFinanceMutation(({ transferId, ...input }: TransferUpdateData & { transferId: string }) =>
    apiRequest<Transfer>(`/transfers/${id(transferId)}`, json('PUT', input)),
  );

export const useConfirmTransfer = () =>
  useFinanceMutation(({ transferId, date }: { transferId: string; date: string }) =>
    apiRequest<Transfer>(`/transfers/${id(transferId)}/confirm`, json('POST', { date })),
  );

export const useReverseTransfer = () =>
  useFinanceMutation((transferId: string) =>
    apiRequest<Transfer>(`/transfers/${id(transferId)}/reverse`, json('POST')),
  );

export const useDeleteTransfer = () =>
  useFinanceMutation((transferId: string) =>
    apiRequest<undefined>(`/transfers/${id(transferId)}`, json('DELETE')),
  );

// ---------- Histórico ----------

export function useHistory(kind: HistoryKind, entityId: string | null) {
  return useQuery({
    queryKey: keys.history(kind, entityId ?? ''),
    queryFn: () => apiRequest<HistoryEvent[]>(`/${kind}/${id(entityId ?? '')}/history`),
    enabled: Boolean(entityId),
  });
}
