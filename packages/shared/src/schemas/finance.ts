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

// ---------- Categorias (LR003) ----------

export const CATEGORY_TYPES = ['income', 'expense'] as const;
export type CategoryType = (typeof CATEGORY_TYPES)[number];
const categoryTypeSchema = z.enum(CATEGORY_TYPES, { message: 'Escolha receita ou despesa.' });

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
};

export const transactionCreateSchema = z.object({
  type: categoryTypeSchema,
  ...transactionFields,
  /** Preenchido quando já foi pago/recebido por inteiro: data do pagamento. */
  settledOn: isoDateSchema.nullish().transform((value) => value ?? null),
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

// ---------- Extrato ----------

export const STATEMENT_KINDS = ['income', 'expense', 'transfer', 'adjustment'] as const;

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
export type CategoryCreateInput = z.input<typeof categoryCreateSchema>;
export type CategoryCreateData = z.output<typeof categoryCreateSchema>;
export type CategoryUpdateInput = z.input<typeof categoryUpdateSchema>;
export type CategoryUpdateData = z.output<typeof categoryUpdateSchema>;
export type CategoryDeleteData = z.output<typeof categoryDeleteSchema>;
export type TransactionCreateInput = z.input<typeof transactionCreateSchema>;
export type TransactionCreateData = z.output<typeof transactionCreateSchema>;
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
