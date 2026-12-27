import { z } from 'zod';
import { RECURRENCE_FREQUENCIES } from '../recurrence.js';
import { isoDateSchema, positiveCentsSchema, uuidSchema } from './common.js';
import { categoryTypeSchema } from './finance.js';

// ---------- Recorrências no cartão (Q-27) e nas contas (Q-33) — LR010 ----------

export const RECURRENCE_STATUSES = ['active', 'paused', 'ended'] as const;
export type RecurrenceStatus = (typeof RECURRENCE_STATUSES)[number];

export const RECURRENCE_STATUS_LABELS: Record<RecurrenceStatus, string> = {
  active: 'Ativa',
  paused: 'Pausada',
  ended: 'Encerrada',
};

export const MAX_OCCURRENCES = 999;

/** Meses lançados à frente nas contas (Q-34). */
export const DEFAULT_MONTHS_AHEAD = 12;
export const MAX_MONTHS_AHEAD = 60;

const optionalUuid = uuidSchema.nullish().transform((value) => value ?? null);

const recurrenceFields = {
  /** Destino: cartão (só despesa) ou conta. Exatamente um dos dois. */
  cardId: optionalUuid,
  accountId: optionalUuid,
  description: z
    .string({ message: 'Informe a descrição.' })
    .trim()
    .min(1, { message: 'Informe a descrição.' })
    .max(120, { message: 'Use até 120 caracteres.' }),
  amountCents: positiveCentsSchema,
  categoryId: uuidSchema,
  notes: z
    .string()
    .trim()
    .max(1000, { message: 'Use até 1000 caracteres.' })
    .nullish()
    .transform((value) => value || null),
  /** Q-31: vai para cada compra lançada. */
  personId: uuidSchema.nullish().transform((value) => value ?? null),
  frequency: z.enum(RECURRENCE_FREQUENCIES, { message: 'Escolha a frequência.' }),
  /** RF097: término por data ou por quantidade, os dois opcionais (no máximo um). */
  endDate: isoDateSchema.nullish().transform((value) => value ?? null),
  maxOccurrences: z
    .number({ message: 'Informe a quantidade.' })
    .int({ message: 'Informe a quantidade.' })
    .min(1, { message: 'Use pelo menos 1 cobrança.' })
    .max(MAX_OCCURRENCES, { message: `Use até ${MAX_OCCURRENCES} cobranças.` })
    .nullish()
    .transform((value) => value ?? null),
  monthsAhead: z
    .number({ message: 'Informe quantos meses.' })
    .int({ message: 'Informe quantos meses.' })
    .min(1, { message: 'Use pelo menos 1 mês.' })
    .max(MAX_MONTHS_AHEAD, { message: `Use até ${MAX_MONTHS_AHEAD} meses.` })
    .default(DEFAULT_MONTHS_AHEAD),
  /** UC004: cobranças lançadas agora acima do limite só com confirmação. */
  confirmOverLimit: z.boolean().default(false),
};

type TargetShape = { cardId: string | null; accountId: string | null };
const oneTarget = (value: TargetShape) => (value.cardId === null) !== (value.accountId === null);
const oneTargetIssue = { message: 'Escolha a conta ou o cartão.', path: ['accountId'] };

// Diária por anos seriam milhares de lançamentos de uma vez.
type AheadShape = { frequency: string; monthsAhead: number };
const aheadFits = (value: AheadShape) =>
  value.frequency !== 'daily' || value.monthsAhead <= DEFAULT_MONTHS_AHEAD;
const aheadIssue = {
  message: `Na frequência diária, use até ${DEFAULT_MONTHS_AHEAD} meses.`,
  path: ['monthsAhead'],
};

type EndShape = { endDate: string | null; maxOccurrences: number | null };
const oneEnd = (value: EndShape) => value.endDate === null || value.maxOccurrences === null;
const oneEndIssue = {
  message: 'Escolha só um término: data ou quantidade.',
  path: ['maxOccurrences'],
};
const endIssue = { message: 'O término deve ser depois da primeira cobrança.', path: ['endDate'] };

export const recurrenceCreateSchema = z
  .object({
    ...recurrenceFields,
    type: categoryTypeSchema.default('expense'),
    startDate: isoDateSchema,
    /** Conta: as datas até hoje já foram pagas ou recebidas, cada uma no próprio dia. */
    pastSettled: z.boolean().default(false),
  })
  .refine(oneTarget, oneTargetIssue)
  .refine((value) => value.cardId === null || value.type === 'expense', {
    message: 'No cartão, só despesas.',
    path: ['type'],
  })
  .refine(aheadFits, aheadIssue)
  .refine(oneEnd, oneEndIssue)
  .refine((value) => value.endDate === null || value.endDate >= value.startDate, endIssue);

/** RF099: a edição vale para as próximas cobranças; as já lançadas não mudam. */
export const recurrenceUpdateSchema = z
  .object({
    ...recurrenceFields,
    nextDate: isoDateSchema,
    version: z.number().int().min(1),
  })
  .refine(oneTarget, oneTargetIssue)
  .refine(aheadFits, aheadIssue)
  .refine(oneEnd, oneEndIssue)
  .refine((value) => value.endDate === null || value.endDate >= value.nextDate, endIssue);

export const recurrenceListQuerySchema = z.object({
  status: z.enum(RECURRENCE_STATUSES).optional(),
  cardId: uuidSchema.optional(),
  accountId: uuidSchema.optional(),
});

export type RecurrenceCreateInput = z.input<typeof recurrenceCreateSchema>;
export type RecurrenceCreateData = z.output<typeof recurrenceCreateSchema>;
export type RecurrenceUpdateInput = z.input<typeof recurrenceUpdateSchema>;
export type RecurrenceUpdateData = z.output<typeof recurrenceUpdateSchema>;
export type RecurrenceListQuery = z.output<typeof recurrenceListQuerySchema>;
