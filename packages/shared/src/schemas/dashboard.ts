import { z } from 'zod';
import { uuidSchema } from './common.js';
import { CATEGORY_TYPES } from './finance.js';
import { yearMonthSchema } from './planning.js';

/** Horizontes da previsão de saldo (RF056, L-12). */
export const FORECAST_HORIZONS = [30, 90, 180, 365] as const;
export type ForecastHorizon = (typeof FORECAST_HORIZONS)[number];

/** Filtro de situação do dashboard (RF052): realizado, previsto ou ambos. */
export const DASHBOARD_STATUSES = ['all', 'realized', 'forecast'] as const;
export type DashboardStatus = (typeof DASHBOARD_STATUSES)[number];

/** Janela máxima da lista de vencimentos (Q-24: padrão 7 dias, "ver todos" até 30). */
export const UPCOMING_DEFAULT_DAYS = 7;
export const UPCOMING_MAX_DAYS = 30;

/** Filtros comuns do dashboard (RF052). Conta e cartão são mutuamente exclusivos. */
const filters = {
  accountId: uuidSchema.optional(),
  cardId: uuidSchema.optional(),
  categoryId: uuidSchema.optional(),
  status: z.enum(DASHBOARD_STATUSES).default('all'),
};

const exclusive = (value: { accountId?: string; cardId?: string }) =>
  !(value.accountId && value.cardId);
const exclusiveMessage = {
  message: 'Filtre por uma conta ou por um cartão, não pelos dois.',
  path: ['cardId'],
};

export const dashboardQuerySchema = z
  .object({ month: yearMonthSchema, compareMonth: yearMonthSchema.optional(), ...filters })
  .refine(exclusive, exclusiveMessage);
export type DashboardQueryInput = z.input<typeof dashboardQuerySchema>;
export type DashboardQuery = z.output<typeof dashboardQuerySchema>;

/** RF060: lançamentos que compõem um indicador do dashboard. */
export const dashboardFactsQuerySchema = z
  .object({ month: yearMonthSchema, type: z.enum(CATEGORY_TYPES).optional(), ...filters })
  .refine(exclusive, exclusiveMessage);
export type DashboardFactsQueryInput = z.input<typeof dashboardFactsQuerySchema>;
export type DashboardFactsQuery = z.output<typeof dashboardFactsQuerySchema>;

export const evolutionQuerySchema = z
  .object({
    month: yearMonthSchema,
    months: z.coerce.number().int().min(3).max(12).default(6),
    ...filters,
  })
  .refine(exclusive, exclusiveMessage);
export type EvolutionQueryInput = z.input<typeof evolutionQuerySchema>;
export type EvolutionQuery = z.output<typeof evolutionQuerySchema>;

export const forecastQuerySchema = z.object({
  horizon: z.coerce
    .number()
    .int()
    .refine((value) => (FORECAST_HORIZONS as readonly number[]).includes(value), {
      message: 'Escolha 30, 90, 180 ou 365 dias.',
    })
    .default(30),
  accountId: uuidSchema.optional(),
});
export type ForecastQueryInput = z.input<typeof forecastQuerySchema>;
export type ForecastQuery = z.output<typeof forecastQuerySchema>;

export const upcomingQuerySchema = z.object({
  days: z.coerce.number().int().min(0).max(UPCOMING_MAX_DAYS).default(UPCOMING_DEFAULT_DAYS),
  accountId: uuidSchema.optional(),
});
export type UpcomingQueryInput = z.input<typeof upcomingQuerySchema>;
export type UpcomingQuery = z.output<typeof upcomingQuerySchema>;
