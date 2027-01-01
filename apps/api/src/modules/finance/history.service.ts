import { Injectable } from '@nestjs/common';
import { formatBRL, type HistoryEvent } from '@opelaris/shared';
import type { EntityManager } from 'typeorm';
import { AuditService } from '../audit/audit.service.js';

export type FinanceEntity =
  | 'account'
  | 'category'
  | 'transaction'
  | 'transfer'
  | 'card'
  | 'purchase'
  | 'invoice'
  | 'budget'
  | 'recurrence'
  | 'piggy_bank'
  | 'person';

/** Valor anterior e novo de um campo alterado. */
export type FieldChange = { from: unknown; to: unknown };

const FIELD_LABELS: Record<string, string> = {
  name: 'nome',
  type: 'tipo',
  institution: 'instituição',
  color: 'cor',
  icon: 'ícone',
  description: 'descrição',
  parentId: 'categoria superior',
  amountCents: 'valor',
  categoryId: 'categoria',
  accountId: 'conta',
  fromAccountId: 'conta de origem',
  toAccountId: 'conta de destino',
  date: 'data',
  dueDate: 'vencimento',
  notes: 'observações',
  feeCents: 'tarifa',
  brand: 'bandeira',
  limitCents: 'limite',
  closingDay: 'dia de fechamento',
  dueDay: 'dia de vencimento',
  defaultAccountId: 'conta para pagamento',
  totalCents: 'valor',
  installments: 'parcelas',
  paidOutsideCount: 'parcelas pagas fora do Opelaris',
  cardId: 'cartão',
  frequency: 'frequência',
  nextDate: 'próxima data',
  endDate: 'data de término',
  maxOccurrences: 'quantidade de vezes',
  monthsAhead: 'meses à frente',
  targetCents: 'objetivo',
  personId: 'pessoa',
};

const MONEY_FIELDS = new Set([
  'amountCents',
  'feeCents',
  'limitCents',
  'totalCents',
  'targetCents',
]);
const NUMBER_FIELDS = new Set([
  'closingDay',
  'dueDay',
  'installments',
  'paidOutsideCount',
  'monthsAhead',
]);

const DATE_FIELDS = new Set(['date', 'dueDate', 'nextDate', 'endDate']);

/** Concordância do "alterado" com o nome do campo (pt-BR). */
const FEMININE_FIELDS = new Set([
  'description',
  'color',
  'institution',
  'categoryId',
  'accountId',
  'fromAccountId',
  'toAccountId',
  'date',
  'brand',
  'defaultAccountId',
  'parentId',
  'frequency',
  'maxOccurrences',
  'personId',
]);
const changedWord = (field: string) =>
  field === 'notes' ? 'alteradas' : FEMININE_FIELDS.has(field) ? 'alterada' : 'alterado';

const brDate = (iso: unknown) =>
  typeof iso === 'string' ? iso.split('-').reverse().join('/') : '';
const money = (value: unknown) => (typeof value === 'number' ? formatBRL(value) : '—');

/** Histórico visível (RF033, RF046, L-14) a partir de audit_events, sem dados sensíveis. */
@Injectable()
export class HistoryService {
  constructor(private readonly audit: AuditService) {}

  record(
    manager: EntityManager,
    ctx: { workspaceId: string; userId: string },
    entityType: FinanceEntity,
    entityId: string,
    action: string,
    changes: Record<string, unknown> | null = null,
  ): Promise<void> {
    return this.audit.record(manager, {
      workspaceId: ctx.workspaceId,
      actorUserId: ctx.userId,
      entityType,
      entityId,
      action,
      changes,
    });
  }

  /** Campos que mudaram entre o estado anterior e o novo (só os informados em `next`). */
  diff<T extends object>(previous: T, next: Partial<T>): Record<string, FieldChange> {
    const changes: Record<string, FieldChange> = {};
    for (const [key, value] of Object.entries(next)) {
      const before = (previous as Record<string, unknown>)[key];
      if (value !== undefined && value !== before) changes[key] = { from: before, to: value };
    }
    return changes;
  }

  async list(
    manager: EntityManager,
    workspaceId: string,
    entityType: FinanceEntity,
    entityId: string,
  ): Promise<HistoryEvent[]> {
    const rows: {
      id: string;
      action: string;
      changes: Record<string, unknown> | null;
      created_at: Date;
    }[] = await manager.query(
      `SELECT id, action, changes, created_at FROM audit_events
          WHERE workspace_id = $1 AND entity_type = $2 AND entity_id = $3
          ORDER BY created_at DESC, id DESC LIMIT 100`,
      [workspaceId, entityType, entityId],
    );
    return rows.map((row) => ({
      id: row.id,
      action: row.action,
      summary: summarize(row.action, row.changes ?? {}),
      createdAt: row.created_at.toISOString(),
    }));
  }
}

function summarize(action: string, changes: Record<string, unknown>): string {
  switch (action) {
    case 'created':
      return 'Criado.';
    case 'receivable_created':
      return 'Criada pelas compras no cartão.';
    case 'updated': {
      const parts = Object.entries(changes).map(([field, change]) => {
        const label = FIELD_LABELS[field] ?? field;
        const { from, to } = change as FieldChange;
        if (MONEY_FIELDS.has(field)) return `${label}: ${money(from)} → ${money(to)}`;
        if (NUMBER_FIELDS.has(field)) return `${label}: ${String(from)} → ${String(to)}`;
        if (DATE_FIELDS.has(field))
          return `${label}: ${brDate(from) || '—'} → ${brDate(to) || '—'}`;
        return `${label} ${changedWord(field)}`;
      });
      return parts.length ? `Alterado — ${parts.join('; ')}.` : 'Alterado.';
    }
    case 'settled':
      return `Pagamento de ${money(changes.amountCents)} em ${brDate(changes.settledOn)}.`;
    case 'settlement_reversed':
      return `Pagamento de ${money(changes.amountCents)} de ${brDate(changes.settledOn)} estornado.`;
    case 'settlements_moved':
      return 'Pagamentos movidos para a nova conta.';
    case 'canceled':
      return 'Cancelado.';
    case 'confirmed':
      return `Transferência efetivada em ${brDate(changes.date)}.`;
    case 'reversed':
      return 'Transferência estornada.';
    case 'archived':
      return 'Arquivado.';
    case 'unarchived':
      return 'Reativado.';
    case 'adjusted':
      return `Ajuste de saldo de ${money(changes.amountCents)} em ${brDate(changes.date)}: ${String(changes.reason ?? '')}`;
    case 'cycle_changed':
      if (changes.scope === 'correction')
        return `Ciclo corrigido (fechamento dia ${String(changes.closingDay)}, vencimento dia ${String(changes.dueDay)}): todas as faturas e parcelas foram recalculadas.`;
      return changes.scope === 'current'
        ? `Ciclo alterado (fechamento dia ${String(changes.closingDay)}, vencimento dia ${String(changes.dueDay)}), já na fatura atual.`
        : `Ciclo alterado (fechamento dia ${String(changes.closingDay)}, vencimento dia ${String(changes.dueDay)}), a partir da próxima fatura.`;
    case 'invoice_paid':
      return `Pagamento de ${money(changes.amountCents)} em ${brDate(changes.paidOn)}.`;
    case 'invoice_payment_reversed':
      return `Pagamento de ${money(changes.amountCents)} de ${brDate(changes.paidOn)} estornado.`;
    case 'charge_added':
      return `Encargo "${String(changes.description ?? '')}" de ${money(changes.amountCents)} lançado.`;
    case 'charge_removed':
      return `Encargo "${String(changes.description ?? '')}" de ${money(changes.amountCents)} removido.`;
    case 'invoice_adjusted':
      return `Ajuste de ${money(changes.amountCents)} no valor da fatura: ${String(changes.description ?? '')}.`;
    case 'invoice_adjustment_removed':
      return `Ajuste de ${money(changes.amountCents)} removido: ${String(changes.description ?? '')}.`;
    case 'installments_adjusted':
      return `Valor das parcelas ajustado — ${(
        changes.installments as { number: number; from: number; to: number }[]
      )
        .map((item) => `${item.number}ª: ${money(item.from)} → ${money(item.to)}`)
        .join('; ')}.`;
    case 'leftover_credit_removed':
      return `Correção: crédito de ${money(changes.amountCents)} que sobrou do cancelamento foi removido.`;
    case 'refunded':
      return `Estorno de ${money(changes.amountCents)} lançado como crédito na fatura com vencimento em ${brDate(changes.dueDate)}.`;
    case 'anticipated':
      return `${String(changes.count)} parcela(s) antecipada(s) para a fatura com vencimento em ${brDate(changes.dueDate)}${typeof changes.discountCents === 'number' && changes.discountCents > 0 ? `, com desconto de ${money(changes.discountCents)}` : ''}.`;
    case 'purchase_canceled':
      return [
        'Compra cancelada.',
        Number(changes.creditCents) > 0 &&
          `Parcelas já faturadas viraram crédito de ${money(changes.creditCents)}.`,
        Number(changes.removedCreditCents) > 0 &&
          `Estornos de ${money(changes.removedCreditCents)} ainda não faturados saíram da fatura.`,
      ]
        .filter(Boolean)
        .join(' ');
    case 'recurrence_launched':
      return 'Criado automaticamente pela recorrência.';
    case 'paused':
      if (changes.cardArchived) return 'Pausada porque o cartão foi arquivado.';
      return changes.accountArchived ? 'Pausada porque a conta foi arquivada.' : 'Pausada.';
    case 'resumed':
      return 'Retomada.';
    case 'ended':
      return 'Encerrada.';
    case 'completed':
      return 'Terminou: não há mais nada a lançar.';
    case 'piggy_bank_closed':
      return typeof changes.amountCents === 'number' && changes.amountCents > 0
        ? `Encerrado, com ${money(changes.amountCents)} de volta ao disponível da conta.`
        : 'Encerrado.';
    case 'piggy_bank_reopened':
      return 'Reaberto.';
    case 'reassigned':
      return `${String(changes.count ?? 0)} lançamento(s) reclassificado(s).`;
    default:
      return action;
  }
}
