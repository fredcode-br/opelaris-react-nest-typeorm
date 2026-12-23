import { z } from 'zod';
import { parseYearMonth } from '../dates.js';
import { positiveCentsSchema, uuidSchema } from './common.js';
import { CATEGORY_TYPES } from './finance.js';

/** Mês no formato "AAAA-MM". */
export const yearMonthSchema = z
  .string()
  .refine((value) => parseYearMonth(value) !== null, { message: 'Mês inválido.' });

/** Limite de despesa (categoria de despesa) ou meta de receita (categoria de receita) — LR011. */
export const BUDGET_KINDS = ['expense_limit', 'income_goal'] as const;
export type BudgetKind = (typeof BUDGET_KINDS)[number];

export const EXPENSE_LIMIT_STATUSES = ['within', 'warning', 'reached', 'exceeded'] as const;
export type ExpenseLimitStatus = (typeof EXPENSE_LIMIT_STATUSES)[number];
export const INCOME_GOAL_STATUSES = ['in_progress', 'achieved'] as const;
export type IncomeGoalStatus = (typeof INCOME_GOAL_STATUSES)[number];

/** Alerta de limite a partir de 80% do utilizado (RF107, Q-19). */
export const BUDGET_WARNING_PERCENT = 80;
/** "Repetir nos próximos meses": até 12 meses por vez (Q-21). */
export const MAX_BUDGET_REPEAT = 12;

const description = z
  .string()
  .trim()
  .max(255, { message: 'Use até 255 caracteres.' })
  .nullish()
  .transform((value) => value || null);

export const budgetCreateSchema = z.object({
  categoryId: uuidSchema,
  month: yearMonthSchema,
  amountCents: positiveCentsSchema,
  description,
});

export const budgetUpdateSchema = z.object({
  amountCents: positiveCentsSchema,
  description,
  version: z.number().int().min(1),
});

export const budgetRepeatSchema = z.object({
  months: z.coerce
    .number({ message: 'Informe a quantidade de meses.' })
    .int({ message: 'Informe um número inteiro.' })
    .min(1, { message: 'Repita por pelo menos 1 mês.' })
    .max(MAX_BUDGET_REPEAT, { message: `Repita por no máximo ${MAX_BUDGET_REPEAT} meses.` }),
});

export const budgetCopySchema = z.object({ month: yearMonthSchema });

export const budgetMonthQuerySchema = z.object({ month: yearMonthSchema });

export const categoryAnalysisQuerySchema = z
  .object({
    month: yearMonthSchema,
    type: z.enum(CATEGORY_TYPES).default('expense'),
    compareMonth: yearMonthSchema.optional(),
    /** Filtros do dashboard (RF052): por conta (sem cartão) ou por cartão. */
    accountId: uuidSchema.optional(),
    cardId: uuidSchema.optional(),
    status: z.enum(['all', 'realized', 'forecast']).default('all'),
  })
  .refine((value) => !(value.accountId && value.cardId), {
    message: 'Filtre por uma conta ou por um cartão, não pelos dois.',
    path: ['cardId'],
  });
export type CategoryAnalysisQueryInput = z.input<typeof categoryAnalysisQuerySchema>;

export const categoryEntriesQuerySchema = z.object({ month: yearMonthSchema });

export type BudgetCreateInput = z.input<typeof budgetCreateSchema>;
export type BudgetCreateData = z.output<typeof budgetCreateSchema>;
export type BudgetUpdateInput = z.input<typeof budgetUpdateSchema>;
export type BudgetUpdateData = z.output<typeof budgetUpdateSchema>;
export type BudgetRepeatInput = z.input<typeof budgetRepeatSchema>;
export type BudgetRepeatData = z.output<typeof budgetRepeatSchema>;
export type BudgetCopyData = z.output<typeof budgetCopySchema>;
export type CategoryAnalysisQuery = z.output<typeof categoryAnalysisQuerySchema>;
