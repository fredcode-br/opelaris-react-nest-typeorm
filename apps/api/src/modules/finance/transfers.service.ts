import { Injectable } from '@nestjs/common';
import type {
  CategoryRef,
  HistoryEvent,
  Transfer as TransferDto,
  TransferCreateData,
  TransferList,
  TransferListQuery,
  TransferUpdateData,
} from '@opelaris/shared';
import { DataSource, type EntityManager, In, Not } from 'typeorm';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { AccountsService } from './accounts.service.js';
import { CategoriesService } from './categories.service.js';
import { type Account, Category, Transaction, Transfer } from './entities.js';
import { assertActive, assertEffectiveDate, assertVersion, today } from './finance-dates.js';
import { FinanceErrors } from './finance-errors.js';
import { HistoryService } from './history.service.js';
import { LedgerService } from './ledger.service.js';
import { toCents } from './money.js';
import { accountRefJson, categoryRefJson, SqlParams } from './sql.js';
import { TransactionsService } from './transactions.service.js';

/** Categoria padrão da tarifa; as outras são os nomes antigos, se o usuário ainda os tiver (Q-43). */
const DEFAULT_FEE_CATEGORIES = ['Tarifas Bancárias', 'Taxas Bancárias', 'Tarifas bancárias'];

interface TransferRow {
  id: string;
  from_account: TransferDto['fromAccount'];
  to_account: TransferDto['toAccount'];
  amount_cents: string;
  date: string;
  description: string;
  notes: string | null;
  status: TransferDto['status'];
  fee_id: string | null;
  fee_amount: string | null;
  fee_category: CategoryRef | null;
  version: number;
  created_at: Date;
  total: string;
}

const feeDescription = (description: string) => `Tarifa: ${description}`;

/**
 * Transferências entre contas próprias (LR005). Não são receita nem despesa (RF044):
 * só movem saldo, com débito e crédito na mesma transação (RF043). Data até hoje →
 * efetivada; data futura → agendada, confirmada manualmente (RF042).
 */
@Injectable()
export class TransfersService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly ledger: LedgerService,
    private readonly accounts: AccountsService,
    private readonly categories: CategoriesService,
    private readonly transactions: TransactionsService,
    private readonly historyLog: HistoryService,
  ) {}

  async list(workspaceId: string, query: TransferListQuery): Promise<TransferList> {
    const params = new SqlParams();
    const where = [`tr.workspace_id = ${params.add(workspaceId)}`];
    if (query.from) where.push(`tr.date >= ${params.add(query.from)}`);
    if (query.to) where.push(`tr.date <= ${params.add(query.to)}`);
    if (query.status) where.push(`tr.status = ${params.add(query.status)}`);
    if (query.accountId) {
      const account = params.add(query.accountId);
      where.push(`(tr.from_account_id = ${account} OR tr.to_account_id = ${account})`);
    }
    const limit = params.add(query.pageSize);
    const offset = params.add((query.page - 1) * query.pageSize);
    const rows = await this.select(
      this.dataSource.manager,
      `${where.join(' AND ')} ORDER BY tr.date DESC, tr.created_at DESC, tr.id DESC LIMIT ${limit} OFFSET ${offset}`,
      params.values,
    );
    return {
      items: rows.map((row) => this.toDto(row)),
      page: query.page,
      pageSize: query.pageSize,
      total: toCents(rows[0]?.total ?? 0),
    };
  }

  async get(
    workspaceId: string,
    id: string,
    manager = this.dataSource.manager,
  ): Promise<TransferDto> {
    const [row] = await this.select(manager, 'tr.workspace_id = $1 AND tr.id = $2', [
      workspaceId,
      id,
    ]);
    if (!row) throw FinanceErrors.notFound('Transferência');
    return this.toDto(row);
  }

  async create(ctx: AuthContext, data: TransferCreateData): Promise<TransferDto> {
    return this.dataSource.transaction(async (manager) => {
      const { from, to } = await this.loadAccounts(manager, ctx.workspaceId, data, true);
      const completed = data.date <= today();
      this.assertDate(data.date, from, to, completed);

      const transfer = await manager.save(
        manager.create(Transfer, {
          workspaceId: ctx.workspaceId,
          fromAccountId: from.id,
          toAccountId: to.id,
          amountCents: data.amountCents,
          date: data.date,
          description: data.description ?? `Transferência para ${to.name}`,
          notes: data.notes,
          status: completed ? 'completed' : 'scheduled',
          reversedAt: null,
        }),
      );
      if (completed) await this.post(manager, transfer);
      await this.historyLog.record(manager, ctx, 'transfer', transfer.id, 'created');
      if (data.feeCents) {
        await this.createFee(manager, ctx, transfer, data.feeCents, data.feeCategoryId, completed);
      }
      return this.get(ctx.workspaceId, transfer.id, manager);
    });
  }

  /** RF046 + Q-15: edição recalcula os dois saldos por lançamentos compensatórios. */
  async update(ctx: AuthContext, id: string, data: TransferUpdateData): Promise<TransferDto> {
    return this.dataSource.transaction(async (manager) => {
      const transfer = await this.lock(manager, ctx.workspaceId, id);
      assertVersion(transfer.version, data.version);
      if (transfer.status === 'reversed') {
        throw FinanceErrors.invalidState('Transferência estornada não pode ser editada.');
      }
      const completed = transfer.status === 'completed';
      const { from, to } = await this.loadAccounts(manager, ctx.workspaceId, data, false);
      if (from.id !== transfer.fromAccountId) assertActive(from, 'fromAccountId');
      if (to.id !== transfer.toAccountId) assertActive(to, 'toAccountId');
      this.assertDate(data.date, from, to, completed);

      const fee = await this.activeFee(manager, id);
      const fields = {
        fromAccountId: from.id,
        toAccountId: to.id,
        amountCents: data.amountCents,
        date: data.date,
        description: data.description ?? transfer.description,
        notes: data.notes,
      };
      const changes: Record<string, unknown> = this.historyLog.diff(transfer, fields);
      const feeBefore = fee?.amountCents ?? null;
      if (feeBefore !== data.feeCents) changes.feeCents = { from: feeBefore, to: data.feeCents };

      const moved =
        'fromAccountId' in changes ||
        'toAccountId' in changes ||
        'amountCents' in changes ||
        'date' in changes;
      if (completed && moved) {
        await this.ledger.reverseBySource(manager, ctx.workspaceId, { transferId: id });
      }
      Object.assign(transfer, fields);
      await manager.save(transfer);
      if (completed && moved) await this.post(manager, transfer);

      await this.syncFee(manager, ctx, transfer, fee, data, completed);
      if (Object.keys(changes).length > 0) {
        await this.historyLog.record(manager, ctx, 'transfer', id, 'updated', changes);
      }
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  /** RF042: efetiva uma transferência agendada na data informada. */
  async confirm(ctx: AuthContext, id: string, date: string): Promise<TransferDto> {
    return this.dataSource.transaction(async (manager) => {
      const transfer = await this.lock(manager, ctx.workspaceId, id);
      if (transfer.status !== 'scheduled') {
        throw FinanceErrors.invalidState('Só transferências agendadas podem ser efetivadas.');
      }
      const from = await this.accounts.load(manager, ctx.workspaceId, transfer.fromAccountId);
      const to = await this.accounts.load(manager, ctx.workspaceId, transfer.toAccountId);
      assertActive(from, 'fromAccountId');
      assertActive(to, 'toAccountId');
      this.assertDate(date, from, to, true);

      transfer.date = date;
      transfer.status = 'completed';
      await manager.save(transfer);
      await this.post(manager, transfer);

      const fee = await this.activeFee(manager, id);
      if (fee) {
        fee.date = date;
        fee.dueDate = date;
        await manager.save(fee);
        await this.transactions.addSettlement(manager, ctx, fee, from, fee.amountCents, date);
      }
      await this.historyLog.record(manager, ctx, 'transfer', id, 'confirmed', { date });
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  /** RF047: transferência efetivada é estornada (com a tarifa, RN019), nunca apagada. */
  async reverse(ctx: AuthContext, id: string): Promise<TransferDto> {
    return this.dataSource.transaction(async (manager) => {
      const transfer = await this.lock(manager, ctx.workspaceId, id);
      if (transfer.status !== 'completed') {
        throw FinanceErrors.invalidState('Só transferências efetivadas podem ser estornadas.');
      }
      await this.ledger.reverseBySource(manager, ctx.workspaceId, { transferId: id });
      transfer.status = 'reversed';
      transfer.reversedAt = new Date();
      await manager.save(transfer);
      const fee = await this.activeFee(manager, id);
      if (fee) await this.transactions.cancelLocked(manager, ctx, fee);
      await this.historyLog.record(manager, ctx, 'transfer', id, 'reversed');
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  /** RF047: agendada pode ser excluída (com a tarifa pendente). */
  async remove(ctx: AuthContext, id: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const transfer = await this.lock(manager, ctx.workspaceId, id);
      if (transfer.status !== 'scheduled') {
        throw FinanceErrors.invalidState(
          'Transferências efetivadas não são excluídas: estorne-as para manter o histórico.',
        );
      }
      const fee = await this.activeFee(manager, id);
      if (fee) await this.transactions.removeLocked(manager, fee);
      await manager.delete(Transfer, { id, workspaceId: ctx.workspaceId });
      await this.historyLog.record(manager, ctx, 'transfer', id, 'deleted', {
        amountCents: transfer.amountCents,
      });
    });
  }

  history(ctx: AuthContext, id: string): Promise<HistoryEvent[]> {
    return this.dataSource.transaction(async (manager) => {
      const exists = await manager.existsBy(Transfer, { id, workspaceId: ctx.workspaceId });
      if (!exists) throw FinanceErrors.notFound('Transferência');
      return this.historyLog.list(manager, ctx.workspaceId, 'transfer', id);
    });
  }

  private async lock(manager: EntityManager, workspaceId: string, id: string): Promise<Transfer> {
    const transfer = await manager.findOne(Transfer, {
      where: { id, workspaceId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!transfer) throw FinanceErrors.notFound('Transferência');
    return transfer;
  }

  /** RF039: contas do próprio ambiente, distintas (o esquema já garante) e ativas. */
  private async loadAccounts(
    manager: EntityManager,
    workspaceId: string,
    data: { fromAccountId: string; toAccountId: string },
    requireActive: boolean,
  ): Promise<{ from: Account; to: Account }> {
    const from = await this.accounts.load(manager, workspaceId, data.fromAccountId);
    const to = await this.accounts.load(manager, workspaceId, data.toAccountId);
    if (requireActive) {
      assertActive(from, 'fromAccountId');
      assertActive(to, 'toAccountId');
    }
    return { from, to };
  }

  /** Q-14 para efetivadas; agendadas só não podem ser anteriores aos saldos iniciais. */
  private assertDate(date: string, from: Account, to: Account, completed: boolean): void {
    if (completed) {
      assertEffectiveDate(date, from, 'date');
      assertEffectiveDate(date, to, 'date');
      return;
    }
    for (const account of [from, to]) {
      if (date < account.initialBalanceDate) {
        throw FinanceErrors.dateBeforeInitialBalance(
          'date',
          account.name,
          account.initialBalanceDate,
        );
      }
    }
  }

  /** Débito na origem e crédito no destino, juntos (RF043). */
  private async post(manager: EntityManager, transfer: Transfer): Promise<void> {
    const base = {
      workspaceId: transfer.workspaceId,
      entryDate: transfer.date,
      kind: 'transfer' as const,
      transferId: transfer.id,
    };
    await this.ledger.post(manager, {
      ...base,
      accountId: transfer.fromAccountId,
      amountCents: -transfer.amountCents,
    });
    await this.ledger.post(manager, {
      ...base,
      accountId: transfer.toAccountId,
      amountCents: transfer.amountCents,
    });
  }

  private async activeFee(manager: EntityManager, transferId: string): Promise<Transaction | null> {
    return manager.findOne(Transaction, {
      where: { transferId, status: Not('canceled') },
      lock: { mode: 'pessimistic_write' },
    });
  }

  /** Categoria da tarifa: a escolhida, ou "Tarifas bancárias", ou "Outros" de despesa. */
  private async feeCategory(
    manager: EntityManager,
    workspaceId: string,
    categoryId: string | null,
  ): Promise<string> {
    if (categoryId) {
      await this.categories.assertUsable(
        manager,
        workspaceId,
        categoryId,
        'expense',
        'feeCategoryId',
      );
      return categoryId;
    }
    const candidates = await manager.find(Category, {
      where: [
        { workspaceId, type: 'expense', name: In(DEFAULT_FEE_CATEGORIES) },
        { workspaceId, type: 'expense', isSystem: true },
      ],
    });
    const active = candidates.filter((item) => !item.isSystem && !item.archivedAt);
    const preferred =
      DEFAULT_FEE_CATEGORIES.map((name) => active.find((item) => item.name === name)).find(
        Boolean,
      ) ?? candidates.find((item) => item.isSystem);
    if (!preferred) throw FinanceErrors.notFound('Categoria');
    return preferred.id;
  }

  private async createFee(
    manager: EntityManager,
    ctx: AuthContext,
    transfer: Transfer,
    feeCents: number,
    feeCategoryId: string | null,
    completed: boolean,
  ): Promise<void> {
    await this.transactions.insert(manager, ctx, {
      type: 'expense',
      description: feeDescription(transfer.description),
      amountCents: feeCents,
      categoryId: await this.feeCategory(manager, ctx.workspaceId, feeCategoryId),
      accountId: transfer.fromAccountId,
      date: transfer.date,
      dueDate: transfer.date,
      notes: null,
      personId: null,
      transferId: transfer.id,
      settledOn: completed ? transfer.date : null,
    });
  }

  /** A tarifa acompanha a transferência: valor, conta de origem, data e status. */
  private async syncFee(
    manager: EntityManager,
    ctx: AuthContext,
    transfer: Transfer,
    fee: Transaction | null,
    data: TransferUpdateData,
    completed: boolean,
  ): Promise<void> {
    if (!data.feeCents) {
      if (!fee) return;
      if (completed) await this.transactions.cancelLocked(manager, ctx, fee);
      else await this.transactions.removeLocked(manager, fee);
      return;
    }
    if (!fee) {
      await this.createFee(manager, ctx, transfer, data.feeCents, data.feeCategoryId, completed);
      return;
    }
    const categoryId = data.feeCategoryId
      ? await this.feeCategory(manager, ctx.workspaceId, data.feeCategoryId)
      : fee.categoryId;
    const fields = {
      description: feeDescription(transfer.description),
      amountCents: data.feeCents,
      categoryId,
      accountId: transfer.fromAccountId,
      date: transfer.date,
      dueDate: transfer.date,
    };
    const changes = this.historyLog.diff(fee, fields);
    if (Object.keys(changes).length === 0) return;

    if (fields.accountId !== fee.accountId) {
      const account = await this.accounts.load(manager, ctx.workspaceId, fields.accountId);
      assertActive(account, 'fromAccountId');
    }
    // Refaz o pagamento da tarifa com os novos dados (estorno + novo pagamento).
    for (const settlement of await this.transactions.activeSettlements(manager, fee.id)) {
      await this.transactions.undoSettlement(manager, ctx, fee, settlement);
    }
    Object.assign(fee, fields);
    fee.status = 'pending';
    await manager.save(fee);
    await this.historyLog.record(manager, ctx, 'transaction', fee.id, 'updated', changes);
    if (completed) {
      const account = await this.accounts.load(manager, ctx.workspaceId, fee.accountId);
      await this.transactions.addSettlement(manager, ctx, fee, account, fee.amountCents, fee.date);
    }
  }

  private select(manager: EntityManager, where: string, values: unknown[]): Promise<TransferRow[]> {
    return manager.query(
      `SELECT tr.id, tr.amount_cents, tr.date, tr.description, tr.notes, tr.status, tr.version, tr.created_at,
              ${accountRefJson('fa')} AS from_account, ${accountRefJson('ta')} AS to_account,
              f.id AS fee_id, f.amount_cents AS fee_amount,
              CASE WHEN f.id IS NULL THEN NULL ELSE ${categoryRefJson('fc', 'fp')} END AS fee_category,
              COUNT(*) OVER () AS total
         FROM transfers tr
         JOIN accounts fa ON fa.id = tr.from_account_id
         JOIN accounts ta ON ta.id = tr.to_account_id
         LEFT JOIN LATERAL (
           SELECT x.id, x.amount_cents, x.category_id FROM transactions x
            WHERE x.transfer_id = tr.id
            ORDER BY x.status = 'canceled', x.created_at DESC LIMIT 1
         ) f ON true
         LEFT JOIN categories fc ON fc.id = f.category_id
         LEFT JOIN categories fp ON fp.id = fc.parent_id
        WHERE ${where}`,
      values,
    );
  }

  private toDto(row: TransferRow): TransferDto {
    return {
      id: row.id,
      fromAccount: row.from_account,
      toAccount: row.to_account,
      amountCents: toCents(row.amount_cents),
      date: row.date,
      description: row.description,
      notes: row.notes,
      status: row.status,
      fee:
        row.fee_id && row.fee_category
          ? {
              transactionId: row.fee_id,
              amountCents: toCents(row.fee_amount),
              category: row.fee_category,
            }
          : null,
      version: row.version,
      createdAt: row.created_at.toISOString(),
    };
  }
}
