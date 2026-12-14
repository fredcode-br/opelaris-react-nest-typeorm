import { Injectable } from '@nestjs/common';
import { formatBRL, type HistoryEvent } from '@opelaris/shared';
import type { EntityManager } from 'typeorm';
import { AuditService } from '../audit/audit.service.js';

export type FinanceEntity = 'account' | 'category' | 'transaction' | 'transfer';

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
};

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
    case 'updated': {
      const parts = Object.entries(changes).map(([field, change]) => {
        const label = FIELD_LABELS[field] ?? field;
        const { from, to } = change as FieldChange;
        if (field === 'amountCents' || field === 'feeCents') {
          return `${label}: ${money(from)} → ${money(to)}`;
        }
        if (field === 'date' || field === 'dueDate')
          return `${label}: ${brDate(from)} → ${brDate(to)}`;
        return `${label} alterado`;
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
    case 'reassigned':
      return `${String(changes.count ?? 0)} lançamento(s) reclassificado(s).`;
    default:
      return action;
  }
}
