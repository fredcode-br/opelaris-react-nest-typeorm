import type { RecurrenceFrequency } from '../recurrence.js';
import type { RecurrenceStatus } from '../schemas/recurrences.js';
import type { PurchaseStatus } from '../schemas/finance.js';
import type { CardRef, CategoryRef } from './finance.js';
import type { PersonRef } from './people.js';

/** Compra recorrente no cartão (LR010, Q-27). */
export interface Recurrence {
  id: string;
  card: CardRef;
  category: CategoryRef;
  /** Quem deve pagar cada cobrança (Q-31). */
  person: PersonRef | null;
  description: string;
  amountCents: number;
  frequency: RecurrenceFrequency;
  startDate: string;
  /** Próxima cobrança; se pausada, a que valeria ao retomar hoje. `null` = não há mais. */
  nextDate: string | null;
  endDate: string | null;
  maxOccurrences: number | null;
  launchedCount: number;
  notes: string | null;
  status: RecurrenceStatus;
  version: number;
}

export interface RecurrenceDetail extends Recurrence {
  /** RF101: compras lançadas por ela, da mais recente para a mais antiga (até 24). */
  purchases: { id: string; date: string; totalCents: number; status: PurchaseStatus }[];
}
