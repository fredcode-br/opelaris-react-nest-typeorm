import type { RecurrenceFrequency } from '../recurrence.js';
import type { RecurrenceStatus } from '../schemas/recurrences.js';
import type { CategoryType, PurchaseStatus, TransactionStatus } from '../schemas/finance.js';
import type { AccountRef, CardRef, CategoryRef } from './finance.js';
import type { PersonRef } from './people.js';

/** Compra recorrente no cartão (Q-27) ou receita/despesa recorrente numa conta (Q-33). */
export interface Recurrence {
  id: string;
  type: CategoryType;
  /** Só um dos dois: cartão ou conta. */
  card: CardRef | null;
  account: AccountRef | null;
  category: CategoryRef;
  /** Quem deve pagar cada cobrança (Q-31). */
  person: PersonRef | null;
  description: string;
  amountCents: number;
  frequency: RecurrenceFrequency;
  startDate: string;
  /**
   * Próxima data; se pausada, a que valeria ao retomar hoje. `null` = não há mais.
   * Em conta, é a do lançamento já criado à frente enquanto ele seguir em aberto e sem mudanças.
   */
  nextDate: string | null;
  endDate: string | null;
  maxOccurrences: number | null;
  launchedCount: number;
  /** Conta: quantos meses de lançamentos ficam criados à frente (Q-34). */
  monthsAhead: number;
  notes: string | null;
  status: RecurrenceStatus;
  version: number;
}

export interface RecurrenceDetail extends Recurrence {
  /** RF101: o que ela lançou, do mais recente para o mais antigo (até 24). */
  purchases: { id: string; date: string; totalCents: number; status: PurchaseStatus }[];
  transactions: { id: string; dueDate: string; amountCents: number; status: TransactionStatus }[];
}
