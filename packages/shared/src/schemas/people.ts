import { z } from 'zod';
import { phoneSchema } from './auth.js';

// ---------- Pessoas e lembretes pelo WhatsApp (Q-31) ----------

const personFields = {
  name: z
    .string({ message: 'Informe o nome.' })
    .transform((value) => value.trim().replace(/\s+/g, ' '))
    .pipe(z.string().min(1, 'Informe o nome.').max(80, 'Use até 80 caracteres.')),
  /** Guardado em E.164; precisa ser um número com WhatsApp. */
  phone: phoneSchema,
  /** Desligado: a pessoa continua nas movimentações, mas não recebe mensagens. */
  remindersEnabled: z.boolean().default(true),
};

export const personCreateSchema = z.object(personFields);
export const personUpdateSchema = z.object({
  ...personFields,
  version: z.number({ message: 'Versão ausente.' }).int().min(1),
});

export const REMINDER_STATUSES = ['sent', 'failed', 'unconfirmed'] as const;
/**
 * `sent`: aceita pelo WhatsApp; `failed`: recusada; `unconfirmed`: sem resposta, então não é
 * repetida, para a pessoa não receber a mesma cobrança duas vezes.
 */
export type ReminderStatus = (typeof REMINDER_STATUSES)[number];

export type PersonCreateInput = z.input<typeof personCreateSchema>;
export type PersonCreateData = z.output<typeof personCreateSchema>;
export type PersonUpdateData = z.output<typeof personUpdateSchema>;
