import type {
  Account,
  AccountCreateData,
  AccountList,
  AccountUpdateData,
  AdjustmentCreateData,
  Card,
  CardCreateData,
  CardList,
  CardSchedule,
  CardUpdateData,
  Category,
  CategoryCreateData,
  CategoryUpdateData,
  HistoryEvent,
  InvoiceAdjustmentCreateInput,
  InvoiceChargeCreateData,
  InvoiceDetail,
  InvoicePaymentCreateData,
  InvoiceSummary,
  PersonCreateInput,
  PersonDetail,
  PersonList,
  PersonUpdateData,
  PiggyBank,
  PiggyBankCreateData,
  PiggyBankDetail,
  PiggyBankMoveData,
  PiggyBankUpdateData,
  PurchaseAnticipateInput,
  PurchaseCreateInput,
  PurchaseDetail,
  PurchaseInstallmentsData,
  PurchaseList,
  PurchaseListQuery,
  PurchaseUpdateInput,
  Recurrence,
  RecurrenceCreateInput,
  RecurrenceDetail,
  RecurrenceUpdateInput,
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
  cards: [...financeKey, 'cards'] as const,
  card: (id: string) => [...financeKey, 'cards', id] as const,
  cardInvoices: (id: string) => [...financeKey, 'cards', id, 'invoices'] as const,
  schedule: (id: string, query: object) => [...financeKey, 'schedule', id, query] as const,
  invoice: (id: string) => [...financeKey, 'invoice', id] as const,
  purchases: (query: Partial<PurchaseListQuery>) => [...financeKey, 'purchases', query] as const,
  purchase: (id: string) => [...financeKey, 'purchase', id] as const,
  recurrences: [...financeKey, 'recurrences'] as const,
  piggyBanks: (accountId: string) => [...financeKey, 'piggy-banks', { accountId }] as const,
  piggyBank: (id: string) => [...financeKey, 'piggy-banks', id] as const,
  people: [...financeKey, 'people'] as const,
  person: (id: string) => [...financeKey, 'people', id] as const,
  recurrence: (id: string) => [...financeKey, 'recurrences', id] as const,
};

export type HistoryKind =
  | 'accounts'
  | 'categories'
  | 'transactions'
  | 'transfers'
  | 'cards'
  | 'purchases'
  | 'invoices'
  | 'budgets'
  | 'recurrences'
  | 'piggy-banks';

export const json = (method: string, body?: unknown): RequestInit => ({
  method,
  body: body === undefined ? undefined : JSON.stringify(body),
});

/** Query string sem campos vazios. */
export function toQuery(params: object): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const id = (value: string) => encodeURIComponent(value);

/** Mutação que invalida todo o núcleo financeiro ao concluir. */
export function useFinanceMutation<TInput, TOutput>(request: (input: TInput) => Promise<TOutput>) {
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

// ---------- Cofrinhos ----------

export function usePiggyBanks(accountId: string) {
  return useQuery({
    queryKey: keys.piggyBanks(accountId),
    queryFn: () => apiRequest<PiggyBank[]>(`/piggy-banks${toQuery({ accountId })}`),
  });
}

export function usePiggyBank(piggyBankId: string) {
  return useQuery({
    queryKey: keys.piggyBank(piggyBankId),
    queryFn: () => apiRequest<PiggyBankDetail>(`/piggy-banks/${id(piggyBankId)}`),
  });
}

export const useCreatePiggyBank = () =>
  useFinanceMutation((input: PiggyBankCreateData) =>
    apiRequest<PiggyBankDetail>('/piggy-banks', json('POST', input)),
  );

export const useUpdatePiggyBank = () =>
  useFinanceMutation(({ piggyBankId, ...input }: PiggyBankUpdateData & { piggyBankId: string }) =>
    apiRequest<PiggyBankDetail>(`/piggy-banks/${id(piggyBankId)}`, json('PATCH', input)),
  );

export type PiggyBankMove = 'deposit' | 'withdraw';

export const useMovePiggyBank = () =>
  useFinanceMutation(
    ({
      piggyBankId,
      move,
      ...input
    }: PiggyBankMoveData & { piggyBankId: string; move: PiggyBankMove }) =>
      apiRequest<PiggyBankDetail>(`/piggy-banks/${id(piggyBankId)}/${move}`, json('POST', input)),
  );

export const useClosePiggyBank = () =>
  useFinanceMutation(({ piggyBankId, closed }: { piggyBankId: string; closed: boolean }) =>
    apiRequest<PiggyBankDetail>(
      `/piggy-banks/${id(piggyBankId)}/${closed ? 'close' : 'reopen'}`,
      json('POST'),
    ),
  );

export const useDeletePiggyBank = () =>
  useFinanceMutation((piggyBankId: string) =>
    apiRequest<undefined>(`/piggy-banks/${id(piggyBankId)}`, json('DELETE')),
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
  useFinanceMutation(
    ({ transactionId, following }: { transactionId: string; following: boolean }) =>
      apiRequest<undefined>(
        `/transactions/${id(transactionId)}${following ? '?scope=following' : ''}`,
        json('DELETE'),
      ),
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

// ---------- Cartões, faturas e compras ----------

export function useCards() {
  return useQuery({ queryKey: keys.cards, queryFn: () => apiRequest<CardList>('/cards') });
}

export function useCard(cardId: string) {
  return useQuery({
    queryKey: keys.card(cardId),
    queryFn: () => apiRequest<Card>(`/cards/${id(cardId)}`),
  });
}

export function useCardInvoices(cardId: string) {
  return useQuery({
    queryKey: keys.cardInvoices(cardId),
    queryFn: () => apiRequest<InvoiceSummary[]>(`/cards/${id(cardId)}/invoices`),
  });
}

export function useCardSchedule(
  cardId: string | null,
  query: { date: string; installments: number; totalCents: number },
) {
  return useQuery({
    queryKey: keys.schedule(cardId ?? '', query),
    queryFn: () => apiRequest<CardSchedule>(`/cards/${id(cardId ?? '')}/schedule${toQuery(query)}`),
    enabled: Boolean(cardId) && Boolean(query.date),
    placeholderData: keepPreviousData,
  });
}

export const useCreateCard = () =>
  useFinanceMutation((input: CardCreateData) => apiRequest<Card>('/cards', json('POST', input)));

export const useUpdateCard = () =>
  useFinanceMutation(({ cardId, ...input }: CardUpdateData & { cardId: string }) =>
    apiRequest<Card>(`/cards/${id(cardId)}`, json('PUT', input)),
  );

export const useArchiveCard = () =>
  useFinanceMutation(({ cardId, archived }: { cardId: string; archived: boolean }) =>
    apiRequest<Card>(`/cards/${id(cardId)}/${archived ? 'archive' : 'unarchive'}`, json('POST')),
  );

export const useDeleteCard = () =>
  useFinanceMutation((cardId: string) =>
    apiRequest<undefined>(`/cards/${id(cardId)}`, json('DELETE')),
  );

export function useInvoice(invoiceId: string | null) {
  return useQuery({
    queryKey: keys.invoice(invoiceId ?? ''),
    queryFn: () => apiRequest<InvoiceDetail>(`/invoices/${id(invoiceId ?? '')}`),
    enabled: Boolean(invoiceId),
  });
}

export const usePayInvoice = () =>
  useFinanceMutation(({ invoiceId, ...input }: InvoicePaymentCreateData & { invoiceId: string }) =>
    apiRequest<InvoiceDetail>(`/invoices/${id(invoiceId)}/payments`, json('POST', input)),
  );

export const useReverseInvoicePayment = () =>
  useFinanceMutation(({ invoiceId, paymentId }: { invoiceId: string; paymentId: string }) =>
    apiRequest<InvoiceDetail>(
      `/invoices/${id(invoiceId)}/payments/${id(paymentId)}/reverse`,
      json('POST'),
    ),
  );

export const useAddInvoiceCharge = () =>
  useFinanceMutation(({ invoiceId, ...input }: InvoiceChargeCreateData & { invoiceId: string }) =>
    apiRequest<InvoiceDetail>(`/invoices/${id(invoiceId)}/charges`, json('POST', input)),
  );

export const useRemoveInvoiceCharge = () =>
  useFinanceMutation(({ invoiceId, itemId }: { invoiceId: string; itemId: string }) =>
    apiRequest<InvoiceDetail>(`/invoices/${id(invoiceId)}/charges/${id(itemId)}`, json('DELETE')),
  );

export const useAdjustInvoice = () =>
  useFinanceMutation(
    ({ invoiceId, ...input }: InvoiceAdjustmentCreateInput & { invoiceId: string }) =>
      apiRequest<InvoiceDetail>(`/invoices/${id(invoiceId)}/adjustments`, json('POST', input)),
  );

export const useRemoveInvoiceAdjustment = () =>
  useFinanceMutation(({ invoiceId, itemId }: { invoiceId: string; itemId: string }) =>
    apiRequest<InvoiceDetail>(
      `/invoices/${id(invoiceId)}/adjustments/${id(itemId)}`,
      json('DELETE'),
    ),
  );

export function usePurchases(query: Partial<PurchaseListQuery>) {
  return useQuery({
    queryKey: keys.purchases(query),
    queryFn: () => apiRequest<PurchaseList>(`/purchases${toQuery(query)}`),
    placeholderData: keepPreviousData,
  });
}

export function usePurchase(purchaseId: string | null) {
  return useQuery({
    queryKey: keys.purchase(purchaseId ?? ''),
    queryFn: () => apiRequest<PurchaseDetail>(`/purchases/${id(purchaseId ?? '')}`),
    enabled: Boolean(purchaseId),
  });
}

export const useCreatePurchase = () =>
  useFinanceMutation((input: PurchaseCreateInput) =>
    apiRequest<PurchaseDetail>('/purchases', json('POST', input)),
  );

export const useUpdatePurchase = () =>
  useFinanceMutation(({ purchaseId, ...input }: PurchaseUpdateInput & { purchaseId: string }) =>
    apiRequest<PurchaseDetail>(`/purchases/${id(purchaseId)}`, json('PUT', input)),
  );

export const useAdjustInstallments = () =>
  useFinanceMutation(
    ({ purchaseId, ...input }: PurchaseInstallmentsData & { purchaseId: string }) =>
      apiRequest<PurchaseDetail>(`/purchases/${id(purchaseId)}/installments`, json('PUT', input)),
  );

export const useRefundPurchase = () =>
  useFinanceMutation(({ purchaseId, amountCents }: { purchaseId: string; amountCents: number }) =>
    apiRequest<PurchaseDetail>(
      `/purchases/${id(purchaseId)}/refunds`,
      json('POST', { amountCents }),
    ),
  );

export const useCancelPurchase = () =>
  useFinanceMutation((purchaseId: string) =>
    apiRequest<PurchaseDetail>(`/purchases/${id(purchaseId)}/cancel`, json('POST')),
  );

export const useAnticipatePurchase = () =>
  useFinanceMutation(({ purchaseId, ...input }: PurchaseAnticipateInput & { purchaseId: string }) =>
    apiRequest<PurchaseDetail>(`/purchases/${id(purchaseId)}/anticipate`, json('POST', input)),
  );

// ---------- Recorrências no cartão e nas contas ----------

export function useRecurrences() {
  return useQuery({
    queryKey: keys.recurrences,
    queryFn: () => apiRequest<Recurrence[]>('/recurrences'),
  });
}

export function useRecurrence(recurrenceId: string) {
  return useQuery({
    queryKey: keys.recurrence(recurrenceId),
    queryFn: () => apiRequest<RecurrenceDetail>(`/recurrences/${id(recurrenceId)}`),
  });
}

export const useCreateRecurrence = () =>
  useFinanceMutation((input: RecurrenceCreateInput) =>
    apiRequest<RecurrenceDetail>('/recurrences', json('POST', input)),
  );

export const useUpdateRecurrence = () =>
  useFinanceMutation(
    ({ recurrenceId, ...input }: RecurrenceUpdateInput & { recurrenceId: string }) =>
      apiRequest<RecurrenceDetail>(`/recurrences/${id(recurrenceId)}`, json('PUT', input)),
  );

export const useRecurrenceAction = () =>
  useFinanceMutation(
    ({ recurrenceId, action }: { recurrenceId: string; action: 'pause' | 'resume' | 'end' }) =>
      apiRequest<RecurrenceDetail>(`/recurrences/${id(recurrenceId)}/${action}`, json('POST')),
  );

// ---------- Pessoas ----------

export function usePeople() {
  return useQuery({ queryKey: keys.people, queryFn: () => apiRequest<PersonList>('/people') });
}

export function usePerson(personId: string) {
  return useQuery({
    queryKey: keys.person(personId),
    queryFn: () => apiRequest<PersonDetail>(`/people/${id(personId)}`),
  });
}

export const useCreatePerson = () =>
  useFinanceMutation((input: PersonCreateInput) =>
    apiRequest<PersonDetail>('/people', json('POST', input)),
  );

export const useUpdatePerson = () =>
  useFinanceMutation(({ personId, ...input }: PersonUpdateData & { personId: string }) =>
    apiRequest<PersonDetail>(`/people/${id(personId)}`, json('PATCH', input)),
  );

export const useDeletePerson = () =>
  useFinanceMutation((personId: string) =>
    apiRequest<undefined>(`/people/${id(personId)}`, json('DELETE')),
  );

// ---------- Histórico ----------

export function useHistory(kind: HistoryKind, entityId: string | null) {
  return useQuery({
    queryKey: keys.history(kind, entityId ?? ''),
    queryFn: () => apiRequest<HistoryEvent[]>(`/${kind}/${id(entityId ?? '')}/history`),
    enabled: Boolean(entityId),
  });
}
