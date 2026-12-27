import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  type CategoryType,
  type HistoryEvent,
  installmentDate,
  type InstallmentPlan,
  planInstallments,
  type SettlementCreateInput,
  type Transaction as TransactionDto,
  type TransactionCreateData,
  type TransactionDeleteQuery,
  type TransactionDetail,
  type TransactionList,
  type TransactionListQuery,
  type TransactionUpdateData,
  type Settlement as SettlementDto,
} from '@opelaris/shared';
import { DataSource, type EntityManager } from 'typeorm';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { AccountsService } from './accounts.service.js';
import { CategoriesService } from './categories.service.js';
import { type Account, Settlement, Transaction } from './entities.js';
import { assertActive, assertEffectiveDate, assertVersion, today } from './finance-dates.js';
import { FinanceErrors } from './finance-errors.js';
import { HistoryService } from './history.service.js';
import { LedgerService } from './ledger.service.js';
import { toCents } from './money.js';
import { PeopleService } from './people.service.js';
import { ReceivablesService } from './receivables.service.js';
import { accountRefJson, cardItemsJson, categoryRefJson, personRefJson, SqlParams } from './sql.js';

type Ctx = Pick<AuthContext, 'workspaceId' | 'userId'>;

const SORT_COLUMNS: Record<TransactionListQuery['sort'], string> = {
  date: 't.date',
  dueDate: 't.due_date',
  amount: 't.amount_cents',
  description: 'lower(t.description)',
};

interface TransactionRow {
  id: string;
  type: CategoryType;
  description: string;
  amount_cents: string;
  settled: string;
  status: TransactionDto['status'];
  date: string;
  due_date: string;
  notes: string | null;
  category: TransactionDto['category'];
  account: TransactionDto['account'];
  person: TransactionDto['person'];
  transfer_id: string | null;
  card_id: string | null;
  invoice_id: string | null;
  recurrence_id: string | null;
  installment_group_id: string | null;
  installment_number: number | null;
  installments_count: number | null;
  version: number;
  created_at: Date;
  total: string;
}

/** Status de quitado conforme o tipo (RF029). */
export const settledStatus = (type: CategoryType) => (type === 'income' ? 'received' : 'paid');

/** Receita gerada pelas compras no cartão (Q-32): o resto segue as compras. */
const RECEIVABLE_EDITABLE = new Set(['categoryId', 'accountId', 'notes']);

/** Sinal no saldo: receita entra, despesa sai. */
const signed = (type: CategoryType, cents: number) => (type === 'income' ? cents : -cents);

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (match) => `\\${match}`);

/** Receitas e despesas com pagamentos parciais, estornos e histórico (LR004). */
@Injectable()
export class TransactionsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly ledger: LedgerService,
    private readonly accounts: AccountsService,
    private readonly categories: CategoriesService,
    private readonly people: PeopleService,
    private readonly receivables: ReceivablesService,
    private readonly historyLog: HistoryService,
  ) {}

  async list(workspaceId: string, query: TransactionListQuery): Promise<TransactionList> {
    const params = new SqlParams();
    const where = [`t.workspace_id = ${params.add(workspaceId)}`];
    if (query.from) where.push(`t.date >= ${params.add(query.from)}`);
    if (query.to) where.push(`t.date <= ${params.add(query.to)}`);
    if (query.type) where.push(`t.type = ${params.add(query.type)}`);
    if (query.accountId) where.push(`t.account_id = ${params.add(query.accountId)}`);
    if (query.categoryId) {
      const category = params.add(query.categoryId);
      where.push(`(c.id = ${category} OR c.parent_id = ${category})`);
    }
    if (query.status === 'overdue') {
      where.push(`t.status = 'pending' AND t.due_date < ${params.add(today())}`);
    } else if (query.status) {
      where.push(`t.status = ${params.add(query.status)}`);
    }
    if (query.minCents !== undefined) where.push(`t.amount_cents >= ${params.add(query.minCents)}`);
    if (query.maxCents !== undefined) where.push(`t.amount_cents <= ${params.add(query.maxCents)}`);
    if (query.q) {
      const term = params.add(`%${escapeLike(query.q)}%`);
      where.push(`(t.description ILIKE ${term} OR t.notes ILIKE ${term})`);
    }
    const direction = query.order === 'asc' ? 'ASC' : 'DESC';
    const order = `${SORT_COLUMNS[query.sort]} ${direction}, t.created_at ${direction}, t.id ${direction}`;
    const limit = params.add(query.pageSize);
    const offset = params.add((query.page - 1) * query.pageSize);

    const rows = await this.select(
      this.dataSource.manager,
      `${where.join(' AND ')} ORDER BY ${order} LIMIT ${limit} OFFSET ${offset}`,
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
  ): Promise<TransactionDetail> {
    const [row] = await this.select(manager, 't.workspace_id = $1 AND t.id = $2', [
      workspaceId,
      id,
    ]);
    if (!row) throw FinanceErrors.notFoundMasculine('Lançamento');
    const settlements: {
      id: string;
      amount_cents: string;
      settled_on: string;
      account: SettlementDto['account'];
      reversed_at: Date | null;
      created_at: Date;
    }[] = await manager.query(
      `SELECT s.id, s.amount_cents, s.settled_on, ${accountRefJson('a')} AS account, s.reversed_at, s.created_at
         FROM settlements s JOIN accounts a ON a.id = s.account_id
        WHERE s.workspace_id = $1 AND s.transaction_id = $2
        ORDER BY s.settled_on, s.created_at`,
      [workspaceId, id],
    );
    return {
      ...this.toDto(row),
      cardItems: await this.cardItems(manager, row),
      installments: await this.installments(manager, workspaceId, row),
      settlements: settlements.map((item) => ({
        id: item.id,
        amountCents: toCents(item.amount_cents),
        settledOn: item.settled_on,
        account: item.account,
        reversedAt: item.reversed_at?.toISOString() ?? null,
        createdAt: item.created_at.toISOString(),
      })),
    };
  }

  async create(ctx: AuthContext, data: TransactionCreateData): Promise<TransactionDetail> {
    const { installment, ...fields } = data;
    return this.dataSource.transaction(async (manager) => {
      const first = installment
        ? await this.insertInstallments(manager, ctx, fields, installment)
        : await this.insert(manager, ctx, { ...fields, transferId: null });
      return this.get(ctx.workspaceId, first.id, manager);
    });
  }

  /** Q-35: da parcela atual à última, uma por mês. As anteriores não são lançadas. */
  private async insertInstallments(
    manager: EntityManager,
    ctx: Ctx,
    fields: Omit<TransactionCreateData, 'installment'>,
    plan: InstallmentPlan,
  ): Promise<Transaction> {
    const installmentGroupId = randomUUID();
    const created: Transaction[] = [];
    for (const { number, amountCents, offset } of planInstallments(fields.amountCents, plan)) {
      created.push(
        await this.insert(manager, ctx, {
          ...fields,
          amountCents,
          date: installmentDate(fields.date, offset),
          dueDate: installmentDate(fields.dueDate, offset),
          settledOn: offset === 0 ? fields.settledOn : null,
          transferId: null,
          installmentGroupId,
          installmentNumber: number,
          installmentsCount: plan.count,
        }),
      );
    }
    const [first] = created;
    if (!first) throw new Error('Parcelamento sem parcelas.');
    return first;
  }

  /**
   * Cria o lançamento e, se `settledOn` vier, já o liquida por inteiro.
   * Também usado para a tarifa de transferência (RF045).
   */
  async insert(
    manager: EntityManager,
    ctx: Ctx,
    data: Omit<TransactionCreateData, 'installment'> &
      Pick<Transaction, 'transferId'> &
      Partial<Pick<Transaction, 'installmentGroupId' | 'installmentNumber' | 'installmentsCount'>>,
  ): Promise<Transaction> {
    const account = await this.accounts.load(manager, ctx.workspaceId, data.accountId);
    assertActive(account, 'accountId');
    await this.categories.assertUsable(manager, ctx.workspaceId, data.categoryId, data.type);
    await this.people.assertUsable(manager, ctx.workspaceId, data.personId);
    if (data.settledOn) assertEffectiveDate(data.settledOn, account, 'settledOn');

    const { settledOn, ...fields } = data;
    const transaction = await manager.save(
      manager.create(Transaction, { ...fields, workspaceId: ctx.workspaceId, status: 'pending' }),
    );
    await this.historyLog.record(manager, ctx, 'transaction', transaction.id, 'created');
    if (settledOn) {
      await this.addSettlement(
        manager,
        ctx,
        transaction,
        account,
        transaction.amountCents,
        settledOn,
      );
    }
    return transaction;
  }

  async update(
    ctx: AuthContext,
    id: string,
    data: TransactionUpdateData,
  ): Promise<TransactionDetail> {
    return this.dataSource.transaction(async (manager) => {
      const transaction = await this.lock(manager, ctx.workspaceId, id);
      if (transaction.transferId) throw FinanceErrors.feeManagedByTransfer();
      assertVersion(transaction.version, data.version);
      if (transaction.status === 'canceled') {
        throw FinanceErrors.invalidState('Lançamento cancelado não pode ser editado.');
      }
      const { version: _version, ...fields } = data;
      if (transaction.cardId) {
        const changed = Object.keys(this.historyLog.diff(transaction, fields));
        if (changed.some((field) => !RECEIVABLE_EDITABLE.has(field))) {
          throw FinanceErrors.receivableManagedByCard();
        }
      }
      await this.applyChanges(manager, ctx, transaction, fields);
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  /**
   * Q-15: edição de lançamento com pagamentos recalcula pelo ledger.
   * Troca de conta move os pagamentos (estorno + nova entrada); aumento de valor deixa
   * a diferença pendente; reduzir abaixo do já pago é bloqueado.
   */
  async applyChanges(
    manager: EntityManager,
    ctx: Ctx,
    transaction: Transaction,
    fields: Partial<
      Pick<
        Transaction,
        | 'description'
        | 'amountCents'
        | 'categoryId'
        | 'accountId'
        | 'date'
        | 'dueDate'
        | 'notes'
        | 'personId'
      >
    >,
  ): Promise<void> {
    const changes = this.historyLog.diff(transaction, fields);
    if (Object.keys(changes).length === 0) return;

    if (changes.categoryId) {
      await this.categories.assertUsable(
        manager,
        ctx.workspaceId,
        fields.categoryId as string,
        transaction.type,
      );
    }
    if (changes.personId) {
      await this.people.assertUsable(manager, ctx.workspaceId, fields.personId ?? null);
    }
    const active = await this.activeSettlements(manager, transaction.id);
    const settled = active.reduce((sum, item) => sum + item.amountCents, 0);
    const amount = fields.amountCents ?? transaction.amountCents;
    if (amount < settled) throw FinanceErrors.amountBelowSettled(settled);

    if (changes.accountId) {
      const target = await this.accounts.load(manager, ctx.workspaceId, fields.accountId as string);
      assertActive(target, 'accountId');
      for (const settlement of active) {
        assertEffectiveDate(settlement.settledOn, target, 'accountId');
        await this.ledger.reverseBySource(manager, ctx.workspaceId, {
          settlementId: settlement.id,
        });
        settlement.accountId = target.id;
        await manager.save(settlement);
        await this.ledger.post(manager, {
          workspaceId: ctx.workspaceId,
          accountId: target.id,
          amountCents: signed(transaction.type, settlement.amountCents),
          entryDate: settlement.settledOn,
          kind: 'settlement',
          settlementId: settlement.id,
        });
      }
    }

    Object.assign(transaction, fields);
    transaction.status =
      settled > 0 && settled === amount ? settledStatus(transaction.type) : 'pending';
    await manager.save(transaction);
    await this.historyLog.record(manager, ctx, 'transaction', transaction.id, 'updated', changes);
    if (changes.accountId && active.length > 0) {
      await this.historyLog.record(
        manager,
        ctx,
        'transaction',
        transaction.id,
        'settlements_moved',
      );
    }
  }

  /** Pagamento/recebimento total ou parcial (RF032). */
  async settle(
    ctx: AuthContext,
    id: string,
    data: SettlementCreateInput,
  ): Promise<TransactionDetail> {
    return this.dataSource.transaction(async (manager) => {
      const transaction = await this.lock(manager, ctx.workspaceId, id);
      if (transaction.transferId) throw FinanceErrors.feeManagedByTransfer();
      if (transaction.status === 'canceled') {
        throw FinanceErrors.invalidState('Lançamento cancelado não pode ser pago.');
      }
      if (transaction.status !== 'pending') {
        throw FinanceErrors.invalidState('Este lançamento já está quitado.');
      }
      const account = await this.accounts.load(manager, ctx.workspaceId, transaction.accountId);
      await this.addSettlement(
        manager,
        ctx,
        transaction,
        account,
        data.amountCents,
        data.settledOn,
      );
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  /** Q-13: estornar um pagamento desfaz só ele; o lançamento volta a pendente. */
  async reverseSettlement(
    ctx: AuthContext,
    id: string,
    settlementId: string,
  ): Promise<TransactionDetail> {
    return this.dataSource.transaction(async (manager) => {
      await this.receivables.lockOrigin(manager, ctx.workspaceId, id);
      const transaction = await this.lock(manager, ctx.workspaceId, id);
      if (transaction.transferId) throw FinanceErrors.feeManagedByTransfer();
      const settlement = await manager.findOne(Settlement, {
        where: { id: settlementId, transactionId: id, workspaceId: ctx.workspaceId },
      });
      if (!settlement) throw FinanceErrors.notFoundMasculine('Pagamento');
      if (settlement.reversedAt)
        throw FinanceErrors.invalidState('Este pagamento já foi estornado.');
      await this.undoSettlement(manager, ctx, transaction, settlement);
      transaction.status = 'pending';
      await manager.save(transaction);
      await this.syncReceivables(manager, ctx, transaction);
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  /** Q-13: cancelar estorna todos os pagamentos e mantém o lançamento no histórico. */
  async cancel(ctx: AuthContext, id: string): Promise<TransactionDetail> {
    return this.dataSource.transaction(async (manager) => {
      await this.receivables.lockOrigin(manager, ctx.workspaceId, id);
      const transaction = await this.lock(manager, ctx.workspaceId, id);
      if (transaction.transferId) throw FinanceErrors.feeManagedByTransfer();
      if (transaction.status === 'canceled') {
        throw FinanceErrors.invalidState('Este lançamento já está cancelado.');
      }
      await this.cancelLocked(manager, ctx, transaction);
      await this.syncReceivables(manager, ctx, transaction);
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  async cancelLocked(manager: EntityManager, ctx: Ctx, transaction: Transaction): Promise<void> {
    for (const settlement of await this.activeSettlements(manager, transaction.id)) {
      await this.undoSettlement(manager, ctx, transaction, settlement);
    }
    transaction.status = 'canceled';
    await manager.save(transaction);
    await this.historyLog.record(manager, ctx, 'transaction', transaction.id, 'canceled');
  }

  /** RF034: só pendentes que nunca tiveram pagamento podem ser excluídos. */
  async remove(
    ctx: AuthContext,
    id: string,
    scope: TransactionDeleteQuery['scope'] = 'one',
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const transaction = await this.lock(manager, ctx.workspaceId, id);
      if (transaction.transferId) throw FinanceErrors.feeManagedByTransfer();
      if (transaction.cardId) throw FinanceErrors.receivableManagedByCard();
      const following = scope === 'following' ? await this.lockFollowing(manager, transaction) : [];
      for (const item of [transaction, ...following]) {
        await this.removeLocked(manager, item);
        await this.historyLog.record(manager, ctx, 'transaction', item.id, 'deleted', {
          description: item.description,
          amountCents: item.amountCents,
        });
      }
    });
  }

  /** Próximas parcelas que ainda podem ser excluídas; as que já tiveram pagamento ficam (Q-35). */
  private async lockFollowing(
    manager: EntityManager,
    { workspaceId, installmentGroupId, installmentNumber }: Transaction,
  ): Promise<Transaction[]> {
    if (!installmentGroupId) return [];
    const items = await manager
      .createQueryBuilder(Transaction, 't')
      .where('t.workspace_id = :workspaceId', { workspaceId })
      .andWhere('t.installment_group_id = :installmentGroupId', { installmentGroupId })
      .andWhere('t.installment_number > :installmentNumber', { installmentNumber })
      .andWhere("t.status = 'pending'")
      .orderBy('t.installment_number')
      .setLock('pessimistic_write')
      .getMany();
    const result: Transaction[] = [];
    // Conferido depois da trava: um pagamento simultâneo já aparece aqui.
    for (const item of items) {
      if (!(await manager.existsBy(Settlement, { transactionId: item.id }))) result.push(item);
    }
    return result;
  }

  async removeLocked(manager: EntityManager, transaction: Transaction): Promise<void> {
    const hasSettlements = await manager.existsBy(Settlement, { transactionId: transaction.id });
    if (transaction.status !== 'pending' || hasSettlements) {
      throw FinanceErrors.invalidState(
        'Só lançamentos pendentes e sem pagamentos podem ser excluídos. Cancele este lançamento para mantê-lo no histórico.',
      );
    }
    await manager.delete(Transaction, { id: transaction.id, workspaceId: transaction.workspaceId });
  }

  history(ctx: AuthContext, id: string): Promise<HistoryEvent[]> {
    return this.dataSource.transaction(async (manager) => {
      const exists = await manager.existsBy(Transaction, { id, workspaceId: ctx.workspaceId });
      if (!exists) throw FinanceErrors.notFoundMasculine('Lançamento');
      return this.historyLog.list(manager, ctx.workspaceId, 'transaction', id);
    });
  }

  /** Um recebimento desfeito muda quanto crédito das compras cabe em cada receita (Q-32). */
  private async syncReceivables(
    manager: EntityManager,
    ctx: Ctx,
    { cardId }: Transaction,
  ): Promise<void> {
    if (cardId) await this.receivables.sync(manager, ctx, cardId);
  }

  /** Trava a linha (FOR UPDATE) antes de liquidar, estornar ou editar (regra 5). */
  async lock(manager: EntityManager, workspaceId: string, id: string): Promise<Transaction> {
    const transaction = await manager.findOne(Transaction, {
      where: { id, workspaceId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!transaction) throw FinanceErrors.notFoundMasculine('Lançamento');
    return transaction;
  }

  async activeSettlements(manager: EntityManager, transactionId: string): Promise<Settlement[]> {
    return manager
      .createQueryBuilder(Settlement, 's')
      .where('s.transaction_id = :transactionId', { transactionId })
      .andWhere('s.reversed_at IS NULL')
      .orderBy('s.settled_on')
      .addOrderBy('s.created_at')
      .getMany();
  }

  async addSettlement(
    manager: EntityManager,
    ctx: Ctx,
    transaction: Transaction,
    account: Account,
    amountCents: number,
    settledOn: string,
  ): Promise<void> {
    assertEffectiveDate(settledOn, account, 'settledOn');
    const settled = (await this.activeSettlements(manager, transaction.id)).reduce(
      (sum, item) => sum + item.amountCents,
      0,
    );
    const remaining = transaction.amountCents - settled;
    if (amountCents > remaining) throw FinanceErrors.amountExceedsRemaining(remaining);

    const settlement = await manager.save(
      manager.create(Settlement, {
        workspaceId: ctx.workspaceId,
        transactionId: transaction.id,
        accountId: account.id,
        amountCents,
        settledOn,
        reversedAt: null,
      }),
    );
    await this.ledger.post(manager, {
      workspaceId: ctx.workspaceId,
      accountId: account.id,
      amountCents: signed(transaction.type, amountCents),
      entryDate: settledOn,
      kind: 'settlement',
      settlementId: settlement.id,
    });
    if (amountCents === remaining) {
      transaction.status = settledStatus(transaction.type);
      await manager.save(transaction);
    }
    await this.historyLog.record(manager, ctx, 'transaction', transaction.id, 'settled', {
      amountCents,
      settledOn,
    });
  }

  async undoSettlement(
    manager: EntityManager,
    ctx: Ctx,
    transaction: Transaction,
    settlement: Settlement,
  ): Promise<void> {
    await this.ledger.reverseBySource(manager, ctx.workspaceId, { settlementId: settlement.id });
    settlement.reversedAt = new Date();
    await manager.save(settlement);
    await this.historyLog.record(
      manager,
      ctx,
      'transaction',
      transaction.id,
      'settlement_reversed',
      {
        amountCents: settlement.amountCents,
        settledOn: settlement.settledOn,
      },
    );
  }

  /** O que a pessoa gastou na fatura: a composição da receita a receber (Q-32). */
  private async cardItems(
    manager: EntityManager,
    row: TransactionRow,
  ): Promise<TransactionDetail['cardItems']> {
    if (!row.invoice_id || !row.person) return [];
    const [result]: { items: TransactionDetail['cardItems'] }[] = await manager.query(
      `SELECT ${cardItemsJson('$1::uuid', '$2::uuid')} AS items`,
      [row.invoice_id, row.person.id],
    );
    return result?.items ?? [];
  }

  /** As parcelas lançadas do mesmo parcelamento (Q-35). */
  private async installments(
    manager: EntityManager,
    workspaceId: string,
    row: TransactionRow,
  ): Promise<TransactionDetail['installments']> {
    if (!row.installment_group_id) return [];
    const rows = await this.select(
      manager,
      't.workspace_id = $1 AND t.installment_group_id = $2 ORDER BY t.installment_number',
      [workspaceId, row.installment_group_id],
    );
    return rows.map((item) => {
      const { id, amountCents, dueDate, status, overdue, settledCents } = this.toDto(item);
      const number = item.installment_number ?? 0;
      return { id, number, amountCents, dueDate, status, overdue, settledCents };
    });
  }

  private select(
    manager: EntityManager,
    where: string,
    values: unknown[],
  ): Promise<TransactionRow[]> {
    return manager.query(
      `SELECT t.id, t.type, t.description, t.amount_cents, t.status, t.date, t.due_date, t.notes,
              t.transfer_id, t.card_id, t.invoice_id, t.recurrence_id, t.version, t.created_at,
              t.installment_group_id, t.installment_number, t.installments_count,
              COALESCE((SELECT SUM(s.amount_cents) FROM settlements s
                         WHERE s.transaction_id = t.id AND s.reversed_at IS NULL), 0) AS settled,
              ${categoryRefJson('c', 'p')} AS category, ${accountRefJson('a')} AS account,
              ${personRefJson('pe')} AS person,
              COUNT(*) OVER () AS total
         FROM transactions t
         JOIN categories c ON c.id = t.category_id
         LEFT JOIN categories p ON p.id = c.parent_id
         JOIN accounts a ON a.id = t.account_id
         LEFT JOIN people pe ON pe.id = t.person_id
        WHERE ${where}`,
      values,
    );
  }

  private toDto(row: TransactionRow): TransactionDto {
    const amountCents = toCents(row.amount_cents);
    const settledCents = toCents(row.settled);
    return {
      id: row.id,
      type: row.type,
      description: row.description,
      amountCents,
      settledCents,
      remainingCents: row.status === 'canceled' ? 0 : amountCents - settledCents,
      status: row.status,
      overdue: row.status === 'pending' && row.due_date < today(),
      date: row.date,
      dueDate: row.due_date,
      notes: row.notes,
      category: row.category,
      account: row.account,
      person: row.person,
      transferId: row.transfer_id,
      cardId: row.card_id,
      invoiceId: row.invoice_id,
      recurrenceId: row.recurrence_id,
      installment:
        row.installment_number !== null && row.installments_count !== null
          ? { number: row.installment_number, count: row.installments_count }
          : null,
      version: row.version,
      createdAt: row.created_at.toISOString(),
    };
  }
}
