import { z } from 'zod';
import { isoDateSchema, positiveCentsSchema, uuidSchema } from './common.js';

// ---------- Aparência (nomes salvos no banco; a web mapeia para ícones e cores) ----------

export const ICON_NAMES = [
  'house',
  'utensils',
  'shopping-cart',
  'car',
  'fuel',
  'bus',
  'heart-pulse',
  'pill',
  'graduation-cap',
  'book-open',
  'gamepad-2',
  'plane',
  'shopping-bag',
  'shirt',
  'repeat',
  'landmark',
  'percent',
  'receipt',
  'zap',
  'droplet',
  'wifi',
  'smartphone',
  'dumbbell',
  'dog',
  'baby',
  'gift',
  'briefcase',
  'laptop',
  'store',
  'wrench',
  'trending-up',
  'undo-2',
  'wallet',
  'piggy-bank',
  'circle-ellipsis',
  'credit-card',
  'scissors',
  'heart',
  'shield',
  'coffee',
  'sofa',
  'shopping-basket',
  'flower-2',
  'hand-coins',
  'bed',
  'film',
] as const;
export type IconName = (typeof ICON_NAMES)[number];

export const COLOR_NAMES = [
  'emerald',
  'teal',
  'sky',
  'blue',
  'violet',
  'pink',
  'rose',
  'orange',
  'amber',
  'slate',
] as const;
export type ColorName = (typeof COLOR_NAMES)[number];

const iconSchema = z.enum(ICON_NAMES, { message: 'Escolha um ícone.' });
const colorSchema = z.enum(COLOR_NAMES, { message: 'Escolha uma cor.' });

// ---------- Campos de texto ----------

const requiredText = (label: string, max: number) =>
  z
    .string({ message: `Informe ${label}.` })
    .transform((value) => value.trim().replace(/\s+/g, ' '))
    .pipe(z.string().min(1, `Informe ${label}.`).max(max, `Use até ${max} caracteres.`));

/** Texto opcional: vazio vira null. */
const optionalText = (max: number) =>
  z
    .string()
    .max(max, `Use até ${max} caracteres.`)
    .nullish()
    .transform((value) => {
      const trimmed = value?.trim();
      return trimmed ? trimmed : null;
    });

/** Valor em centavos que pode ser negativo (saldo inicial). */
const signedCentsSchema = z
  .number({ message: 'Informe um valor.' })
  .int({ message: 'O valor deve estar em centavos.' })
  .min(-Number.MAX_SAFE_INTEGER, { message: 'Valor muito baixo.' })
  .max(Number.MAX_SAFE_INTEGER, { message: 'Valor muito alto.' });

/** Lock otimista: versão lida pelo cliente (RN011). */
const versionSchema = z.number({ message: 'Versão ausente.' }).int().min(1);

// ---------- Contas (LR002) ----------

export const ACCOUNT_TYPES = [
  'checking',
  'savings',
  'wallet',
  'payment',
  'investment',
  'other',
] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: 'Conta corrente',
  savings: 'Poupança',
  wallet: 'Carteira',
  payment: 'Conta de pagamento',
  investment: 'Investimento',
  other: 'Outra',
};

const accountTypeSchema = z.enum(ACCOUNT_TYPES, { message: 'Escolha o tipo da conta.' });

const accountFields = {
  name: requiredText('o nome da conta', 60),
  type: accountTypeSchema,
  institution: optionalText(80),
  color: colorSchema,
  icon: iconSchema,
  description: optionalText(255),
};

export const accountCreateSchema = z.object({
  ...accountFields,
  /** Saldo na data informada; pode ser negativo (RF014). Imutável depois (RF015). */
  initialBalanceCents: signedCentsSchema,
  initialBalanceDate: isoDateSchema,
});

/** Saldo inicial e sua data não mudam depois do cadastro: correções viram ajustes. */
export const accountUpdateSchema = z.object({ ...accountFields, version: versionSchema });

export const adjustmentCreateSchema = z.object({
  /** Diferença a aplicar no saldo (positiva ou negativa). */
  amountCents: signedCentsSchema.refine((value) => value !== 0, {
    message: 'O ajuste não pode ser zero.',
  }),
  date: isoDateSchema,
  reason: requiredText('o motivo do ajuste', 200),
});

// ---------- Cofrinhos (Q-30) ----------

const piggyBankFields = {
  name: requiredText('o nome do cofrinho', 60),
  targetCents: positiveCentsSchema.nullish().transform((value) => value ?? null),
  color: colorSchema,
  icon: iconSchema,
};

export const piggyBankCreateSchema = z.object({ ...piggyBankFields, accountId: uuidSchema });
/** A conta não muda: para trocar, resgate e guarde em um cofrinho da outra conta. */
export const piggyBankUpdateSchema = z.object({ ...piggyBankFields, version: versionSchema });
/** Guardar ou resgatar: sempre na data de hoje. */
export const piggyBankMoveSchema = z.object({ amountCents: positiveCentsSchema });
export const piggyBankListQuerySchema = z.object({ accountId: uuidSchema.optional() });

// ---------- Categorias (LR003) ----------

export const CATEGORY_TYPES = ['income', 'expense'] as const;
export type CategoryType = (typeof CATEGORY_TYPES)[number];
export const categoryTypeSchema = z.enum(CATEGORY_TYPES, {
  message: 'Escolha receita ou despesa.',
});

export const categoryCreateSchema = z.object({
  name: requiredText('o nome da categoria', 60),
  type: categoryTypeSchema,
  /** Categoria superior (um nível de subcategorias — RF023). */
  parentId: uuidSchema.nullish().transform((value) => value ?? null),
  color: colorSchema,
  icon: iconSchema,
  description: optionalText(255),
});

export const categoryUpdateSchema = categoryCreateSchema.extend({ version: versionSchema });

export const categoryDeleteSchema = z.object({
  /** Para onde levar os lançamentos antes de excluir (RF024). */
  reassignToId: uuidSchema.nullish().transform((value) => value ?? null),
});

// ---------- Receitas e despesas (LR004) ----------

export const TRANSACTION_STATUSES = ['pending', 'paid', 'received', 'canceled'] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

const transactionFields = {
  description: requiredText('a descrição', 120),
  amountCents: positiveCentsSchema,
  categoryId: uuidSchema,
  accountId: uuidSchema,
  /** Data do lançamento. */
  date: isoDateSchema,
  /** Vencimento: define o atraso (RF038). */
  dueDate: isoDateSchema,
  notes: optionalText(1000),
  /** Quem deve pagar (Q-31); recebe lembrete antes do vencimento. */
  personId: uuidSchema.nullish().transform((value) => value ?? null),
};

/** Máximo de parcelas numa conta: financiamentos passam do limite do cartão (ADR-071). */
export const MAX_TRANSACTION_INSTALLMENTS = 120;

const installmentPlanSchema = z
  .object({
    current: z
      .number({ message: 'Informe a parcela atual.' })
      .int({ message: 'Informe a parcela atual.' })
      .min(1, { message: 'Use pelo menos 1.' }),
    count: z
      .number({ message: 'Informe o total de parcelas.' })
      .int({ message: 'Informe o total de parcelas.' })
      .min(2, { message: 'Use pelo menos 2 parcelas.' })
      .max(MAX_TRANSACTION_INSTALLMENTS, {
        message: `Use até ${MAX_TRANSACTION_INSTALLMENTS} parcelas.`,
      }),
    amountIs: z.enum(['installment', 'total'], {
      message: 'Escolha se o valor é da parcela ou o total.',
    }),
  })
  .refine((plan) => plan.current <= plan.count, {
    message: 'Não pode ser maior que o total de parcelas.',
    path: ['current'],
  });

export const transactionCreateSchema = z
  .object({
    type: categoryTypeSchema,
    ...transactionFields,
    /**
     * Preenchido quando já foi pago/recebido por inteiro: data do pagamento. Num parcelamento,
     * vale só para a parcela atual.
     */
    settledOn: isoDateSchema.nullish().transform((value) => value ?? null),
    /** Q-35: lança da parcela atual à última, uma por mês; as datas são as da atual. */
    installment: installmentPlanSchema.nullish().transform((value) => value ?? null),
  })
  .refine(
    ({ installment, amountCents }) =>
      installment?.amountIs !== 'total' || amountCents >= installment.count,
    { message: 'O total precisa ter pelo menos R$ 0,01 por parcela.', path: ['amountCents'] },
  );

/** Num parcelamento, `following` exclui também as próximas parcelas ainda sem pagamento. */
export const transactionDeleteQuerySchema = z.object({
  scope: z.enum(['one', 'following']).default('one'),
});

export const transactionUpdateSchema = z.object({ ...transactionFields, version: versionSchema });

export const settlementCreateSchema = z.object({
  amountCents: positiveCentsSchema,
  settledOn: isoDateSchema,
});

export const TRANSACTION_SORTS = ['date', 'dueDate', 'amount', 'description'] as const;
export const TRANSACTION_STATUS_FILTERS = [...TRANSACTION_STATUSES, 'overdue'] as const;

const optionalUuid = uuidSchema.optional();
const optionalDate = isoDateSchema.optional();
const optionalCents = z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional();

export const transactionListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    sort: z.enum(TRANSACTION_SORTS).default('date'),
    order: z.enum(['asc', 'desc']).default('desc'),
    from: optionalDate,
    to: optionalDate,
    type: categoryTypeSchema.optional(),
    /** Categoria superior inclui as subcategorias. */
    categoryId: optionalUuid,
    accountId: optionalUuid,
    status: z.enum(TRANSACTION_STATUS_FILTERS).optional(),
    minCents: optionalCents,
    maxCents: optionalCents,
    /** Pesquisa em descrição e observações. */
    q: z.string().trim().max(100).optional(),
  })
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    message: 'A data inicial deve ser anterior à final.',
    path: ['to'],
  })
  .refine(
    (query) =>
      query.minCents === undefined ||
      query.maxCents === undefined ||
      query.minCents <= query.maxCents,
    { message: 'O valor mínimo deve ser menor que o máximo.', path: ['maxCents'] },
  );

// ---------- Transferências (LR005) ----------

export const TRANSFER_STATUSES = ['scheduled', 'completed', 'reversed'] as const;
export type TransferStatus = (typeof TRANSFER_STATUSES)[number];

const transferFields = {
  fromAccountId: uuidSchema,
  toAccountId: uuidSchema,
  amountCents: positiveCentsSchema,
  date: isoDateSchema,
  description: optionalText(120),
  notes: optionalText(1000),
  /** Tarifa cobrada na conta de origem: despesa separada e vinculada (RF045). */
  feeCents: positiveCentsSchema.nullish().transform((value) => value ?? null),
  feeCategoryId: uuidSchema.nullish().transform((value) => value ?? null),
};

const distinctAccounts = (value: { fromAccountId: string; toAccountId: string }) =>
  value.fromAccountId !== value.toAccountId;
const distinctMessage = {
  message: 'Escolha contas de origem e destino diferentes.',
  path: ['toAccountId'],
};

export const transferCreateSchema = z
  .object(transferFields)
  .refine(distinctAccounts, distinctMessage);

export const transferUpdateSchema = z
  .object({ ...transferFields, version: versionSchema })
  .refine(distinctAccounts, distinctMessage);

export const transferConfirmSchema = z.object({ date: isoDateSchema });

export const transferListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  from: optionalDate,
  to: optionalDate,
  accountId: optionalUuid,
  status: z.enum(TRANSFER_STATUSES).optional(),
});

// ---------- Cartões de crédito (LR007) ----------

export const CARD_BRANDS = ['visa', 'mastercard', 'elo', 'amex', 'hipercard', 'other'] as const;
export type CardBrand = (typeof CARD_BRANDS)[number];

export const CARD_BRAND_LABELS: Record<CardBrand, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  elo: 'Elo',
  amex: 'American Express',
  hipercard: 'Hipercard',
  other: 'Outra',
};

/** Máximo de parcelas aceito numa compra (decisão técnica, ADR-045). */
export const MAX_INSTALLMENTS = 48;

const daySchema = (label: string) =>
  z
    .number({ message: `Informe o dia de ${label}.` })
    .int({ message: `Informe o dia de ${label}.` })
    .min(1, { message: 'Use um dia entre 1 e 31.' })
    .max(31, { message: 'Use um dia entre 1 e 31.' });

/**
 * Nunca há campo para número do cartão, CVV ou senha (RF071): só dados de identificação
 * que não permitem uso do cartão.
 */
const cardFields = {
  name: requiredText('o nome do cartão', 60),
  institution: optionalText(80),
  brand: z.enum(CARD_BRANDS, { message: 'Escolha a bandeira.' }),
  limitCents: positiveCentsSchema,
  closingDay: daySchema('fechamento'),
  dueDay: daySchema('vencimento'),
  /** Conta sugerida para pagar as faturas (RF064). */
  defaultAccountId: uuidSchema.nullish().transform((value) => value ?? null),
  color: colorSchema,
  icon: iconSchema,
  description: optionalText(255),
};

export const cardCreateSchema = z.object(cardFields);

/**
 * Q-16: ao mudar fechamento/vencimento, o usuário escolhe se vale já na fatura atual, só a
 * partir da próxima ou se é uma correção do cadastro (Q-26: recalcula tudo, até fechadas).
 */
export const CYCLE_CHANGE_SCOPES = ['current', 'next', 'correction'] as const;
export type CycleChangeScope = (typeof CYCLE_CHANGE_SCOPES)[number];

export const cardUpdateSchema = z.object({
  ...cardFields,
  cycleChange: z
    .enum(CYCLE_CHANGE_SCOPES)
    .nullish()
    .transform((value) => value ?? null),
  version: versionSchema,
});

// ---------- Compras no cartão e parcelas (LR009) ----------

export const PURCHASE_STATUSES = ['active', 'canceled'] as const;
export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number];

const installmentsSchema = z
  .number({ message: 'Informe a quantidade de parcelas.' })
  .int({ message: 'Informe a quantidade de parcelas.' })
  .min(1, { message: 'Use pelo menos 1 parcela.' })
  .max(MAX_INSTALLMENTS, { message: `Use até ${MAX_INSTALLMENTS} parcelas.` });

const purchaseFields = {
  cardId: uuidSchema,
  description: requiredText('a descrição', 120),
  totalCents: positiveCentsSchema,
  date: isoDateSchema,
  installments: installmentsSchema,
  categoryId: uuidSchema,
  notes: optionalText(1000),
  /** Quem deve pagar (Q-31); recebe lembrete antes do vencimento. */
  personId: uuidSchema.nullish().transform((value) => value ?? null),
  /** Q-18: parcelas já pagas antes de usar o Opelaris (as primeiras). */
  paidOutsideCount: z.number().int().min(0).default(0),
  /** UC004: compra acima do limite disponível só com confirmação. */
  confirmOverLimit: z.boolean().default(false),
};

type PurchaseShape = { totalCents: number; installments: number; paidOutsideCount: number };
const purchaseRefinements = <T extends z.ZodType<PurchaseShape>>(schema: T) =>
  schema
    .refine((value) => value.totalCents >= value.installments, {
      message: 'O total precisa ter pelo menos R$ 0,01 por parcela.',
      path: ['installments'],
    })
    .refine((value) => value.paidOutsideCount <= value.installments, {
      message: 'Não pode ser maior que a quantidade de parcelas.',
      path: ['paidOutsideCount'],
    });

export const purchaseCreateSchema = purchaseRefinements(z.object(purchaseFields));

export const purchaseUpdateSchema = purchaseRefinements(
  z.object({ ...purchaseFields, version: versionSchema }),
);

/** Estorno parcial: crédito vinculado na próxima fatura aberta (RF091, RN025). */
export const purchaseRefundSchema = z.object({ amountCents: positiveCentsSchema });

/**
 * Q-37: novo valor de cada parcela, da primeira à última. A soma continua igual ao total da
 * compra (conferida na API).
 */
export const purchaseInstallmentsSchema = z.object({
  amounts: z
    .array(positiveCentsSchema)
    .min(2)
    .max(MAX_INSTALLMENTS)
    .refine((items) => Number.isSafeInteger(items.reduce((sum, item) => sum + item, 0)), {
      message: 'Valor muito alto.',
    }),
  version: versionSchema,
});

/** Antecipação feita na instituição (RF092, L-5). */
export const purchaseAnticipateSchema = z.object({
  count: z
    .number({ message: 'Informe quantas parcelas.' })
    .int()
    .min(1, { message: 'Antecipe pelo menos 1 parcela.' }),
  /** Desconto concedido, lançado como crédito vinculado. */
  discountCents: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0),
});

export const purchaseListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    cardId: optionalUuid,
    from: optionalDate,
    to: optionalDate,
    categoryId: optionalUuid,
    status: z.enum(PURCHASE_STATUSES).optional(),
    minCents: optionalCents,
    maxCents: optionalCents,
    q: z.string().trim().max(100).optional(),
  })
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    message: 'A data inicial deve ser anterior à final.',
    path: ['to'],
  });

/** Prévia das parcelas e faturas antes de salvar a compra. */
export const cardScheduleQuerySchema = z.object({
  date: isoDateSchema,
  installments: z.coerce.number().int().min(1).max(MAX_INSTALLMENTS).default(1),
  totalCents: z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER).default(0),
});

// ---------- Faturas (LR008) ----------

export const INVOICE_STATUSES = ['open', 'closed', 'partial', 'paid'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  open: 'Aberta',
  closed: 'Fechada',
  partial: 'Parcialmente paga',
  paid: 'Paga',
};

export const invoicePaymentCreateSchema = z.object({
  accountId: uuidSchema,
  amountCents: positiveCentsSchema,
  paidOn: isoDateSchema,
});

/** Encargos (juros, multa, IOF, anuidade) lançados manualmente (RF080). */
export const invoiceChargeCreateSchema = z.object({
  description: requiredText('a descrição', 120),
  amountCents: positiveCentsSchema,
  categoryId: uuidSchema,
});

/** Q-36: diferença para o valor cobrado pelo banco (ex.: −1 centavo). */
export const invoiceAdjustmentCreateSchema = z.object({
  amountCents: signedCentsSchema.refine((value) => value !== 0, {
    message: 'O ajuste não pode ser zero.',
  }),
  description: optionalText(120),
});

// ---------- Extrato ----------

export const STATEMENT_KINDS = [
  'income',
  'expense',
  'transfer',
  'adjustment',
  'invoice_payment',
] as const;

export const statementQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
  from: optionalDate,
  to: optionalDate,
  categoryId: optionalUuid,
  kind: z.enum(STATEMENT_KINDS).optional(),
});

// ---------- Tipos ----------

export type AccountCreateInput = z.input<typeof accountCreateSchema>;
export type AccountCreateData = z.output<typeof accountCreateSchema>;
export type AccountUpdateInput = z.input<typeof accountUpdateSchema>;
export type AccountUpdateData = z.output<typeof accountUpdateSchema>;
export type AdjustmentCreateInput = z.input<typeof adjustmentCreateSchema>;
export type AdjustmentCreateData = z.output<typeof adjustmentCreateSchema>;
export type PiggyBankCreateInput = z.input<typeof piggyBankCreateSchema>;
export type PiggyBankCreateData = z.output<typeof piggyBankCreateSchema>;
export type PiggyBankUpdateData = z.output<typeof piggyBankUpdateSchema>;
export type PiggyBankMoveData = z.output<typeof piggyBankMoveSchema>;
export type PiggyBankListQuery = z.output<typeof piggyBankListQuerySchema>;
export type CategoryCreateInput = z.input<typeof categoryCreateSchema>;
export type CategoryCreateData = z.output<typeof categoryCreateSchema>;
export type CategoryUpdateInput = z.input<typeof categoryUpdateSchema>;
export type CategoryUpdateData = z.output<typeof categoryUpdateSchema>;
export type CategoryDeleteData = z.output<typeof categoryDeleteSchema>;
export type TransactionCreateInput = z.input<typeof transactionCreateSchema>;
export type TransactionCreateData = z.output<typeof transactionCreateSchema>;
export type TransactionDeleteQuery = z.output<typeof transactionDeleteQuerySchema>;
export type TransactionUpdateInput = z.input<typeof transactionUpdateSchema>;
export type TransactionUpdateData = z.output<typeof transactionUpdateSchema>;
export type SettlementCreateInput = z.input<typeof settlementCreateSchema>;
export type TransactionListQuery = z.output<typeof transactionListQuerySchema>;
export type TransactionListQueryInput = z.input<typeof transactionListQuerySchema>;
export type TransferCreateInput = z.input<typeof transferCreateSchema>;
export type TransferCreateData = z.output<typeof transferCreateSchema>;
export type TransferUpdateInput = z.input<typeof transferUpdateSchema>;
export type TransferUpdateData = z.output<typeof transferUpdateSchema>;
export type TransferListQuery = z.output<typeof transferListQuerySchema>;
export type StatementQuery = z.output<typeof statementQuerySchema>;
export type StatementKind = (typeof STATEMENT_KINDS)[number];

export type CardCreateInput = z.input<typeof cardCreateSchema>;
export type CardCreateData = z.output<typeof cardCreateSchema>;
export type CardUpdateInput = z.input<typeof cardUpdateSchema>;
export type CardUpdateData = z.output<typeof cardUpdateSchema>;
export type PurchaseCreateInput = z.input<typeof purchaseCreateSchema>;
export type PurchaseCreateData = z.output<typeof purchaseCreateSchema>;
export type PurchaseUpdateInput = z.input<typeof purchaseUpdateSchema>;
export type PurchaseUpdateData = z.output<typeof purchaseUpdateSchema>;
export type PurchaseRefundData = z.output<typeof purchaseRefundSchema>;
export type PurchaseInstallmentsData = z.output<typeof purchaseInstallmentsSchema>;
export type PurchaseAnticipateInput = z.input<typeof purchaseAnticipateSchema>;
export type PurchaseAnticipateData = z.output<typeof purchaseAnticipateSchema>;
export type PurchaseListQuery = z.output<typeof purchaseListQuerySchema>;
export type CardScheduleQuery = z.output<typeof cardScheduleQuerySchema>;
export type InvoicePaymentCreateData = z.output<typeof invoicePaymentCreateSchema>;
export type InvoiceChargeCreateData = z.output<typeof invoiceChargeCreateSchema>;
export type InvoiceAdjustmentCreateInput = z.input<typeof invoiceAdjustmentCreateSchema>;
export type InvoiceAdjustmentCreateData = z.output<typeof invoiceAdjustmentCreateSchema>;
