import { Injectable } from '@nestjs/common';
import type {
  Account as AccountDto,
  AccountCreateData,
  AccountList,
  AccountUpdateData,
  AdjustmentCreateData,
  HistoryEvent,
  Statement,
  StatementEntry,
  StatementQuery,
} from '@opelaris/shared';
import { DataSource, type EntityManager } from 'typeorm';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { Account, Adjustment, Recurrence } from './entities.js';
import { assertActive, assertEffectiveDate, assertVersion } from './finance-dates.js';
import { FinanceErrors } from './finance-errors.js';
import { HistoryService } from './history.service.js';
import { LedgerService } from './ledger.service.js';
import { toCents } from './money.js';
import {
  accountRefJson,
  categoryRefJson,
  EFFECTIVE_ENTRY,
  isUniqueViolation,
  SqlParams,
  transactionLabel,
} from './sql.js';

const HAS_MOVEMENTS = (alias: string) => `(
  EXISTS (SELECT 1 FROM account_entries x WHERE x.account_id = ${alias}.id)
  OR EXISTS (SELECT 1 FROM transactions x WHERE x.account_id = ${alias}.id)
  OR EXISTS (SELECT 1 FROM recurrences x WHERE x.account_id = ${alias}.id)
  OR EXISTS (SELECT 1 FROM transfers x WHERE x.from_account_id = ${alias}.id OR x.to_account_id = ${alias}.id)
  OR EXISTS (SELECT 1 FROM adjustments x WHERE x.account_id = ${alias}.id)
  OR EXISTS (SELECT 1 FROM piggy_bank_entries x JOIN piggy_banks b ON b.id = x.piggy_bank_id WHERE b.account_id = ${alias}.id)
)`;

interface AccountRow {
  id: string;
  name: string;
  type: AccountDto['type'];
  institution: string | null;
  description: string | null;
  color: AccountDto['color'];
  icon: AccountDto['icon'];
  initial_balance_cents: string;
  initial_balance_date: string;
  archived: boolean;
  balance: string;
  saved: string;
  has_movements: boolean;
  version: number;
}

/** Contas financeiras, ajustes e extrato (LR002). */
@Injectable()
export class AccountsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly ledger: LedgerService,
    private readonly historyLog: HistoryService,
  ) {}

  async list(workspaceId: string): Promise<AccountList> {
    const items = await this.query(this.dataSource.manager, workspaceId);
    // RF017: arquivadas com saldo continuam no total.
    const totalBalanceCents = items.reduce((sum, account) => sum + account.balanceCents, 0);
    return { items, totalBalanceCents };
  }

  async get(
    workspaceId: string,
    id: string,
    manager = this.dataSource.manager,
  ): Promise<AccountDto> {
    const [account] = await this.query(manager, workspaceId, id);
    if (!account) throw FinanceErrors.notFound('Conta');
    return account;
  }

  /** Carrega a entidade do ambiente (404 se for de outro usuário — RNF002). */
  async load(
    manager: EntityManager,
    workspaceId: string,
    id: string,
    lock = false,
  ): Promise<Account> {
    const account = await manager.findOne(Account, {
      where: { id, workspaceId },
      ...(lock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });
    if (!account) throw FinanceErrors.notFound('Conta');
    return account;
  }

  async create(ctx: AuthContext, data: AccountCreateData): Promise<AccountDto> {
    return this.write(async (manager) => {
      const account = await manager.save(
        manager.create(Account, { ...data, workspaceId: ctx.workspaceId, archivedAt: null }),
      );
      await this.historyLog.record(manager, ctx, 'account', account.id, 'created');
      return this.get(ctx.workspaceId, account.id, manager);
    });
  }

  async update(ctx: AuthContext, id: string, data: AccountUpdateData): Promise<AccountDto> {
    return this.write(async (manager) => {
      const account = await this.load(manager, ctx.workspaceId, id, true);
      assertVersion(account.version, data.version);
      const { version: _version, ...fields } = data;
      const changes = this.historyLog.diff(account, fields);
      if (Object.keys(changes).length > 0) {
        Object.assign(account, fields);
        await manager.save(account);
        await this.historyLog.record(manager, ctx, 'account', id, 'updated', changes);
      }
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  async setArchived(ctx: AuthContext, id: string, archived: boolean): Promise<AccountDto> {
    return this.write(async (manager) => {
      const account = await this.load(manager, ctx.workspaceId, id, true);
      if (Boolean(account.archivedAt) !== archived) {
        account.archivedAt = archived ? new Date() : null;
        await manager.save(account);
        await this.historyLog.record(
          manager,
          ctx,
          'account',
          id,
          archived ? 'archived' : 'unarchived',
        );
        if (archived) await this.pauseRecurrences(manager, ctx, id);
      }
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  /** Conta arquivada não recebe lançamentos: as recorrências dela param (retomada é manual). */
  private async pauseRecurrences(
    manager: EntityManager,
    ctx: AuthContext,
    accountId: string,
  ): Promise<void> {
    const active = await manager.find(Recurrence, {
      where: { accountId, workspaceId: ctx.workspaceId, status: 'active' },
    });
    for (const recurrence of active) {
      recurrence.status = 'paused';
      await manager.save(recurrence);
      await this.historyLog.record(manager, ctx, 'recurrence', recurrence.id, 'paused', {
        accountArchived: true,
      });
    }
  }

  /** RF016: só sem movimentações; caso contrário, arquivar. */
  async remove(ctx: AuthContext, id: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await this.load(manager, ctx.workspaceId, id, true);
      const [row]: { has: boolean }[] = await manager.query(
        `SELECT ${HAS_MOVEMENTS('a')} AS has FROM accounts a WHERE a.id = $1`,
        [id],
      );
      if (row?.has) throw FinanceErrors.accountHasMovements();
      await manager.delete(Account, { id, workspaceId: ctx.workspaceId });
    });
  }

  /** Ajuste: corrige o saldo sem tocar no saldo inicial e fica no extrato (RF015, US002). */
  async adjust(ctx: AuthContext, id: string, data: AdjustmentCreateData): Promise<AccountDto> {
    return this.dataSource.transaction(async (manager) => {
      const account = await this.load(manager, ctx.workspaceId, id, true);
      assertActive(account);
      assertEffectiveDate(data.date, account, 'date');
      const adjustment = await manager.save(
        manager.create(Adjustment, { ...data, workspaceId: ctx.workspaceId, accountId: id }),
      );
      await this.ledger.post(manager, {
        workspaceId: ctx.workspaceId,
        accountId: id,
        amountCents: data.amountCents,
        entryDate: data.date,
        kind: 'adjustment',
        adjustmentId: adjustment.id,
      });
      await this.historyLog.record(manager, ctx, 'account', id, 'adjusted', {
        amountCents: data.amountCents,
        date: data.date,
        reason: data.reason,
      });
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  history(ctx: AuthContext, id: string): Promise<HistoryEvent[]> {
    return this.dataSource.transaction(async (manager) => {
      await this.load(manager, ctx.workspaceId, id);
      return this.historyLog.list(manager, ctx.workspaceId, 'account', id);
    });
  }

  /**
   * Extrato (RF018): movimentações efetivas com saldo após cada uma. Pares estornados
   * (original + estorno na mesma data) não aparecem e não alteram o saldo corrente.
   */
  async statement(workspaceId: string, id: string, query: StatementQuery): Promise<Statement> {
    const manager = this.dataSource.manager;
    const account = await this.get(workspaceId, id, manager);

    const params = new SqlParams();
    const ws = params.add(workspaceId);
    const acc = params.add(id);
    const initial = params.add(account.initialBalanceCents);
    const filters: string[] = [];
    if (query.from) filters.push(`r.entry_date >= ${params.add(query.from)}`);
    if (query.to) filters.push(`r.entry_date <= ${params.add(query.to)}`);
    if (query.kind === 'income' || query.kind === 'expense') {
      filters.push(`r.kind = 'settlement' AND t.type = ${params.add(query.kind)}`);
    } else if (query.kind) {
      filters.push(`r.kind = ${params.add(query.kind)}`);
    }
    if (query.categoryId) {
      const category = params.add(query.categoryId);
      filters.push(`(c.id = ${category} OR c.parent_id = ${category})`);
    }
    const limit = params.add(query.pageSize);
    const offset = params.add((query.page - 1) * query.pageSize);

    const rows: {
      id: string;
      entry_date: string;
      kind: 'settlement' | 'transfer' | 'adjustment' | 'invoice_payment';
      amount_cents: string;
      balance_after: string;
      transaction_id: string | null;
      transaction_type: 'income' | 'expense' | null;
      transaction_description: string | null;
      category: StatementEntry['category'];
      transfer_id: string | null;
      transfer_description: string | null;
      counterpart: StatementEntry['counterpartAccount'];
      reason: string | null;
      invoice_id: string | null;
      card_name: string | null;
      total: string;
    }[] = await manager.query(
      `WITH running AS (
         SELECT e.*, ${initial}::bigint + SUM(e.amount_cents) OVER (ORDER BY e.entry_date, e.created_at, e.id) AS balance_after
           FROM account_entries e
          WHERE e.workspace_id = ${ws} AND e.account_id = ${acc} AND ${EFFECTIVE_ENTRY}
       )
       SELECT r.id, r.entry_date, r.kind, r.amount_cents, r.balance_after,
              t.id AS transaction_id, t.type AS transaction_type, ${transactionLabel('t')} AS transaction_description,
              CASE WHEN c.id IS NULL THEN NULL ELSE ${categoryRefJson('c', 'p')} END AS category,
              tr.id AS transfer_id, tr.description AS transfer_description,
              CASE WHEN oa.id IS NULL THEN NULL ELSE ${accountRefJson('oa')} END AS counterpart,
              ad.reason, inv.id AS invoice_id, cc.name AS card_name, COUNT(*) OVER () AS total
         FROM running r
         LEFT JOIN settlements s ON s.id = r.settlement_id
         LEFT JOIN transactions t ON t.id = s.transaction_id
         LEFT JOIN categories c ON c.id = t.category_id
         LEFT JOIN categories p ON p.id = c.parent_id
         LEFT JOIN transfers tr ON tr.id = r.transfer_id
         LEFT JOIN accounts oa ON oa.id = CASE WHEN tr.from_account_id = r.account_id
                                               THEN tr.to_account_id ELSE tr.from_account_id END
         LEFT JOIN adjustments ad ON ad.id = r.adjustment_id
         LEFT JOIN invoice_payments ip ON ip.id = r.invoice_payment_id
         LEFT JOIN invoices inv ON inv.id = ip.invoice_id
         LEFT JOIN credit_cards cc ON cc.id = inv.card_id
        ${filters.length ? `WHERE ${filters.join(' AND ')}` : ''}
        ORDER BY r.entry_date DESC, r.created_at DESC, r.id DESC
        LIMIT ${limit} OFFSET ${offset}`,
      params.values,
    );

    const [bounds]: { opening: string; closing: string }[] = await manager.query(
      `SELECT $3::bigint + COALESCE(SUM(e.amount_cents) FILTER (WHERE $4::date IS NOT NULL AND e.entry_date < $4::date), 0) AS opening,
              $3::bigint + COALESCE(SUM(e.amount_cents) FILTER (WHERE $5::date IS NULL OR e.entry_date <= $5::date), 0) AS closing
         FROM account_entries e
        WHERE e.workspace_id = $1 AND e.account_id = $2 AND ${EFFECTIVE_ENTRY}`,
      [workspaceId, id, account.initialBalanceCents, query.from ?? null, query.to ?? null],
    );

    return {
      account,
      openingBalanceCents: toCents(bounds?.opening ?? account.initialBalanceCents),
      closingBalanceCents: toCents(bounds?.closing ?? account.balanceCents),
      page: query.page,
      pageSize: query.pageSize,
      total: toCents(rows[0]?.total ?? 0),
      items: rows.map((row) => ({
        id: row.id,
        date: row.entry_date,
        kind: row.kind === 'settlement' ? (row.transaction_type ?? 'expense') : row.kind,
        description:
          row.transaction_description ??
          row.transfer_description ??
          (row.card_name ? `Pagamento da fatura ${row.card_name}` : null) ??
          (row.reason ? `Ajuste: ${row.reason}` : 'Movimentação'),
        amountCents: toCents(row.amount_cents),
        balanceAfterCents: toCents(row.balance_after),
        category: row.category,
        transactionId: row.transaction_id,
        transferId: row.transfer_id,
        invoiceId: row.invoice_id,
        counterpartAccount: row.counterpart,
      })),
    };
  }

  private async query(
    manager: EntityManager,
    workspaceId: string,
    id?: string,
  ): Promise<AccountDto[]> {
    const rows: AccountRow[] = await manager.query(
      `SELECT a.id, a.name, a.type, a.institution, a.description, a.color, a.icon,
              a.initial_balance_cents, a.initial_balance_date, a.archived_at IS NOT NULL AS archived,
              a.initial_balance_cents + COALESCE((SELECT SUM(e.amount_cents) FROM account_entries e WHERE e.account_id = a.id), 0) AS balance,
              COALESCE((SELECT SUM(x.amount_cents) FROM piggy_bank_entries x JOIN piggy_banks b ON b.id = x.piggy_bank_id WHERE b.account_id = a.id), 0) AS saved,
              ${HAS_MOVEMENTS('a')} AS has_movements, a.version
         FROM accounts a
        WHERE a.workspace_id = $1 AND ($2::uuid IS NULL OR a.id = $2)
        ORDER BY a.archived_at IS NOT NULL, lower(a.name)`,
      [workspaceId, id ?? null],
    );
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      type: row.type,
      institution: row.institution,
      description: row.description,
      color: row.color,
      icon: row.icon,
      archived: row.archived,
      initialBalanceCents: toCents(row.initial_balance_cents),
      initialBalanceDate: row.initial_balance_date,
      balanceCents: toCents(row.balance),
      savedCents: toCents(row.saved),
      availableCents: toCents(row.balance) - toCents(row.saved),
      hasMovements: row.has_movements,
      version: row.version,
    }));
  }

  private async write<T>(work: (manager: EntityManager) => Promise<T>): Promise<T> {
    try {
      return await this.dataSource.transaction(work);
    } catch (error) {
      if (isUniqueViolation(error, 'accounts_name_unique')) throw FinanceErrors.accountNameInUse();
      throw error;
    }
  }
}
