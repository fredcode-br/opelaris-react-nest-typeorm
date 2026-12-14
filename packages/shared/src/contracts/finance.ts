import type {
  AccountType,
  CategoryType,
  ColorName,
  IconName,
  StatementKind,
  TransactionStatus,
  TransferStatus,
} from '../schemas/finance.js';

export interface AccountRef {
  id: string;
  name: string;
  color: ColorName;
  icon: IconName;
  archived: boolean;
}

export interface Account extends AccountRef {
  type: AccountType;
  institution: string | null;
  description: string | null;
  initialBalanceCents: number;
  initialBalanceDate: string;
  /** Saldo inicial + entradas efetivadas do ledger (nunca armazenado). */
  balanceCents: number;
  /** Tem lançamentos, transferências ou ajustes (não pode ser excluída — RF016). */
  hasMovements: boolean;
  version: number;
}

export interface AccountList {
  items: Account[];
  /** Soma de todas as contas, inclusive arquivadas com saldo (RF017). */
  totalBalanceCents: number;
}

export interface CategoryRef {
  id: string;
  name: string;
  type: CategoryType;
  color: ColorName;
  icon: IconName;
  /** Nome da categoria superior, quando for subcategoria. */
  parentName: string | null;
  archived: boolean;
}

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  parentId: string | null;
  color: ColorName;
  icon: IconName;
  description: string | null;
  /** "Outros": sempre disponível, não pode ser arquivada nem excluída (RN017). */
  isSystem: boolean;
  archived: boolean;
  /** Lançamentos classificados diretamente nesta categoria. */
  transactionCount: number;
  version: number;
  children: Category[];
}

export interface Settlement {
  id: string;
  amountCents: number;
  settledOn: string;
  account: AccountRef;
  reversedAt: string | null;
  createdAt: string;
}

export interface Transaction {
  id: string;
  type: CategoryType;
  description: string;
  amountCents: number;
  /** Total pago/recebido (liquidações não estornadas). */
  settledCents: number;
  remainingCents: number;
  status: TransactionStatus;
  /** Pendente com vencimento anterior a hoje (calculado — RF038). */
  overdue: boolean;
  date: string;
  dueDate: string;
  notes: string | null;
  category: CategoryRef;
  account: AccountRef;
  /** Tarifa de transferência: id da transferência vinculada (RF045). */
  transferId: string | null;
  version: number;
  createdAt: string;
}

export interface TransactionDetail extends Transaction {
  settlements: Settlement[];
}

export interface TransactionList {
  items: Transaction[];
  page: number;
  pageSize: number;
  total: number;
}

export interface Transfer {
  id: string;
  fromAccount: AccountRef;
  toAccount: AccountRef;
  amountCents: number;
  date: string;
  description: string;
  notes: string | null;
  status: TransferStatus;
  fee: { transactionId: string; amountCents: number; category: CategoryRef } | null;
  version: number;
  createdAt: string;
}

export interface TransferList {
  items: Transfer[];
  page: number;
  pageSize: number;
  total: number;
}

export interface StatementEntry {
  id: string;
  date: string;
  kind: StatementKind;
  description: string;
  /** Positivo = entrada; negativo = saída. */
  amountCents: number;
  /** Saldo da conta logo após esta movimentação. */
  balanceAfterCents: number;
  category: CategoryRef | null;
  transactionId: string | null;
  transferId: string | null;
  /** Conta do outro lado, em transferências. */
  counterpartAccount: AccountRef | null;
}

export interface Statement {
  account: Account;
  /** Saldo antes do período filtrado. */
  openingBalanceCents: number;
  /** Saldo no fim do período filtrado. */
  closingBalanceCents: number;
  items: StatementEntry[];
  page: number;
  pageSize: number;
  total: number;
}

export interface HistoryEvent {
  id: string;
  action: string;
  /** Texto pronto para exibir, em pt-BR. */
  summary: string;
  createdAt: string;
}
