import type { ReminderStatus } from '../schemas/people.js';

export interface PersonRef {
  id: string;
  name: string;
}

/** Pessoa que deve pagar movimentações do usuário (Q-31). */
export interface Person extends PersonRef {
  phone: string;
  remindersEnabled: boolean;
  /** Soma do que está em aberto (parcelas e lançamentos), calculada. */
  openCents: number;
  /** Vencimento mais próximo em aberto, inclusive atrasado. */
  nextDueDate: string | null;
  version: number;
}

export interface PersonList {
  items: Person[];
  reminders: {
    /** O servidor envia mensagens para esta conta. */
    active: boolean;
    daysBefore: number;
  };
}

export interface PersonOpenItem {
  /** Identifica a cobrança (com o vencimento), para não lembrar duas vezes. */
  key: string;
  kind: 'transaction' | 'purchase';
  /** Lançamento ou compra de origem. */
  sourceId: string;
  description: string;
  /** Negativo em créditos (estornos). */
  amountCents: number;
  dueDate: string;
}

export interface PersonReminder {
  id: string;
  dueDate: string;
  amountCents: number;
  status: ReminderStatus;
  createdAt: string;
}

export interface PersonDetail extends Person {
  openItems: PersonOpenItem[];
  /** Os 20 lembretes mais recentes. */
  reminders: PersonReminder[];
}
