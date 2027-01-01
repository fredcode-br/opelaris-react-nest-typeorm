import type {
  AccountType,
  CardBrand,
  InvoiceStatus,
  PurchaseStatus,
  CategoryType,
  ColorName,
  IconName,
  StatementKind,
  TransactionStatus,
  TransferStatus,
} from '../schemas/finance.js';
import type { PersonRef } from './people.js';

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
  /** Parte do saldo guardada em cofrinhos (Q-30). */
  savedCents: number;
  /** Saldo menos o guardado; negativo quando o saldo não cobre mais os cofrinhos. */
  availableCents: number;
  /** Tem lançamentos, transferências, ajustes ou uso de cofrinho (não pode ser excluída — RF016). */
  hasMovements: boolean;
  version: number;
}

export interface AccountList {
  items: Account[];
  /** Soma de todas as contas, inclusive arquivadas com saldo (RF017). */
  totalBalanceCents: number;
}

export interface PiggyBank {
  id: string;
  account: AccountRef;
  name: string;
  /** Objetivo opcional. */
  targetCents: number | null;
  color: ColorName;
  icon: IconName;
  closed: boolean;
  /** Σ do que foi guardado e resgatado (nunca armazenado). */
  savedCents: number;
  /** Parte inteira do progresso; nulo sem objetivo. Pode passar de 100. */
  percent: number | null;
  missingCents: number | null;
  /** Já foi usado: não pode ser excluído, só encerrado. */
  hasEntries: boolean;
  version: number;
}

export interface PiggyBankEntry {
  id: string;
  /** Positivo = guardado; negativo = resgatado. */
  amountCents: number;
  date: string;
}

export interface PiggyBankDetail extends PiggyBank {
  /** As 100 movimentações mais recentes. */
  entries: PiggyBankEntry[];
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
  /** Quem deve pagar (Q-31). */
  person: PersonRef | null;
  /** Tarifa de transferência: id da transferência vinculada (RF045). */
  transferId: string | null;
  /** Receita a receber das compras de outra pessoa no cartão: cartão e fatura (Q-32). */
  cardId: string | null;
  invoiceId: string | null;
  /** Recorrência que gerou o lançamento (RF101, Q-33). */
  recurrenceId: string | null;
  /** Posição no parcelamento (Q-35); nulo quando não é parcelado. */
  installment: { number: number; count: number } | null;
  version: number;
  createdAt: string;
}

/** Outra parcela do mesmo parcelamento (Q-35). */
export interface TransactionInstallment {
  id: string;
  number: number;
  amountCents: number;
  dueDate: string;
  status: TransactionStatus;
  overdue: boolean;
  settledCents: number;
}

/** Parcela que compõe uma receita a receber de compras no cartão (Q-32). */
export interface CardReceivableItem {
  purchaseId: string;
  /** Com o número da parcela: "Geladeira (3/10)". */
  description: string;
  amountCents: number;
}

export interface TransactionDetail extends Transaction {
  /** Vazio fora das receitas geradas pelo cartão. */
  cardItems: CardReceivableItem[];
  /** Todas as parcelas lançadas, em ordem; vazio quando não é parcelado. */
  installments: TransactionInstallment[];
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
  /** Fatura paga, em pagamentos de fatura. */
  invoiceId: string | null;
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

// ---------- Cartões, faturas e compras (Etapa 6) ----------

export interface CardRef {
  id: string;
  name: string;
  color: ColorName;
  icon: IconName;
  archived: boolean;
}

/** Totais, pago e restante são sempre calculados (plano §9.3). */
export interface InvoiceSummary {
  /** `null` quando a fatura ainda não tem nenhum item (nada foi gravado). */
  id: string | null;
  cardId: string;
  closingDate: string;
  dueDate: string;
  /** Parcelas + encargos − créditos ± ajustes desta fatura. */
  itemsCents: number;
  /** Crédito que sobrou da fatura anterior (≤ 0). */
  carriedCreditCents: number;
  /** itemsCents + carriedCreditCents. */
  totalCents: number;
  paidCents: number;
  /** Quanto falta pagar (nunca negativo). */
  remainingCents: number;
  status: InvoiceStatus;
  /** Fechada, com saldo e vencimento antes de hoje (L-15, calculado). */
  overdue: boolean;
  /** Fechada ou com pagamento: compras nela só mudam por cancelamento/crédito (Q-17). */
  locked: boolean;
}

export interface Card extends CardRef {
  institution: string | null;
  brand: CardBrand;
  limitCents: number;
  closingDay: number;
  dueDay: number;
  /** RF067: comprar no dia do fechamento dá o maior prazo (a compra vai para a fatura seguinte). */
  bestPurchaseDay: number;
  defaultAccount: AccountRef | null;
  description: string | null;
  /** Obrigações não liquidadas: todas as parcelas e encargos lançados − créditos − pagamentos. */
  usedCents: number;
  /** RF066: limite − utilizado (negativo = acima do limite). */
  availableCents: number;
  /** Fatura aberta agora (recebe as compras de hoje). */
  currentInvoice: InvoiceSummary;
  overdueInvoices: number;
  /** Tem compras ou faturas: não pode ser excluído, só arquivado (RF070). */
  hasHistory: boolean;
  /** O ciclo já mudou: compras antigas seguem dias anteriores (Q-16), que podem ser corrigidos. */
  hasPastCycles: boolean;
  version: number;
}

export interface CardList {
  items: Card[];
  /** Soma dos cartões ativos. */
  totals: { limitCents: number; usedCents: number; availableCents: number };
}

export interface CardScheduleItem {
  number: number;
  amountCents: number;
  closingDate: string;
  dueDate: string;
}

export interface CardSchedule {
  installments: CardScheduleItem[];
  /** Q-18: parcelas cujo vencimento já passou (prováveis "pagas fora do Opelaris"). */
  suggestedPaidOutside: number;
  availableCents: number;
}

export type InvoiceItemKind = 'installment' | 'charge' | 'credit' | 'adjustment';

export interface InvoiceItem {
  id: string;
  kind: InvoiceItemKind;
  description: string;
  /** Créditos são negativos; ajustes podem ter os dois sinais. */
  amountCents: number;
  category: CategoryRef | null;
  /** Responsável pela compra, se não for o titular (Q-32). */
  person: PersonRef | null;
  purchaseId: string | null;
  purchaseDate: string | null;
  installmentNumber: number | null;
  installmentsCount: number | null;
  anticipated: boolean;
}

export interface InvoicePayment {
  id: string;
  account: AccountRef;
  amountCents: number;
  paidOn: string;
  reversed: boolean;
  createdAt: string;
}

export interface InvoiceDetail extends InvoiceSummary {
  card: CardRef;
  items: InvoiceItem[];
  payments: InvoicePayment[];
}

export type InstallmentStatus = 'paid_outside' | 'paid' | 'billed' | 'open' | 'future';

export interface PurchaseInstallment {
  id: string;
  number: number;
  amountCents: number;
  invoiceId: string | null;
  closingDate: string | null;
  dueDate: string | null;
  status: InstallmentStatus;
  anticipated: boolean;
  /** Q-37: o valor pode ser redistribuído (compra ativa, fatura não fechada nem paga). */
  adjustable: boolean;
}

export interface PurchaseCredit {
  id: string;
  description: string;
  amountCents: number;
  invoiceId: string;
  dueDate: string;
}

export interface Purchase {
  id: string;
  card: CardRef;
  category: CategoryRef;
  /** Quem deve pagar (Q-31). */
  person: PersonRef | null;
  description: string;
  totalCents: number;
  date: string;
  installmentsCount: number;
  paidOutsideCount: number;
  notes: string | null;
  status: PurchaseStatus;
  /** Créditos (estornos e descontos) já lançados. */
  creditedCents: number;
  /** RF093: parcelas liquidadas (fatura paga ou pagas fora do Opelaris). */
  settledCount: number;
  settledCents: number;
  /** RF093: saldo ainda a pagar das parcelas. */
  remainingCents: number;
  /** Q-17: alguma parcela em fatura fechada/paga, antecipada ou com crédito. */
  locked: boolean;
  /** RF101: recorrência que lançou esta compra. */
  recurrenceId: string | null;
  version: number;
}

export interface PurchaseDetail extends Purchase {
  installments: PurchaseInstallment[];
  credits: PurchaseCredit[];
}

export interface PurchaseList {
  items: Purchase[];
  page: number;
  pageSize: number;
  total: number;
}
