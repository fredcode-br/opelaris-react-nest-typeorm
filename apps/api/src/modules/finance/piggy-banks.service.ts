import { Injectable } from '@nestjs/common';
import type {
  HistoryEvent,
  PiggyBank as PiggyBankDto,
  PiggyBankCreateData,
  PiggyBankDetail,
  PiggyBankListQuery,
  PiggyBankMoveData,
  PiggyBankUpdateData,
} from '@opelaris/shared';
import { DataSource, type EntityManager } from 'typeorm';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { AccountsService } from './accounts.service.js';
import { type Account, PiggyBank, PiggyBankEntry } from './entities.js';
import { assertActive, assertVersion, today } from './finance-dates.js';
import { FinanceErrors } from './finance-errors.js';
import { HistoryService } from './history.service.js';
import { toCents } from './money.js';
import { accountRefJson, isUniqueViolation } from './sql.js';

const MAX_ENTRIES = 100;

interface PiggyBankRow {
  id: string;
  account: PiggyBankDto['account'];
  name: string;
  target_cents: string | null;
  color: PiggyBankDto['color'];
  icon: PiggyBankDto['icon'];
  closed: boolean;
  saved: string;
  has_entries: boolean;
  version: number;
}

/**
 * Cofrinhos (Q-30): separam parte do saldo de uma conta. Não são receita, despesa nem
 * transferência (RF118): o saldo da conta fica igual e só o valor livre muda.
 */
@Injectable()
export class PiggyBanksService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly accounts: AccountsService,
    private readonly historyLog: HistoryService,
  ) {}

  async list(workspaceId: string, query: PiggyBankListQuery): Promise<PiggyBankDto[]> {
    const manager = this.dataSource.manager;
    if (query.accountId) await this.accounts.load(manager, workspaceId, query.accountId);
    return this.query(manager, workspaceId, { accountId: query.accountId });
  }

  async get(
    workspaceId: string,
    id: string,
    manager = this.dataSource.manager,
  ): Promise<PiggyBankDetail> {
    const [bank] = await this.query(manager, workspaceId, { id });
    if (!bank) throw FinanceErrors.notFoundMasculine('Cofrinho');
    const entries = await manager.find(PiggyBankEntry, {
      where: { workspaceId, piggyBankId: id },
      order: { createdAt: 'DESC', id: 'DESC' },
      take: MAX_ENTRIES,
    });
    return {
      ...bank,
      entries: entries.map((entry) => ({
        id: entry.id,
        amountCents: entry.amountCents,
        date: entry.entryDate,
      })),
    };
  }

  async create(ctx: AuthContext, data: PiggyBankCreateData): Promise<PiggyBankDetail> {
    return this.write(async (manager) => {
      const account = await this.accounts.load(manager, ctx.workspaceId, data.accountId, true);
      assertActive(account, 'accountId');
      const bank = await manager.save(
        manager.create(PiggyBank, { ...data, workspaceId: ctx.workspaceId, closedAt: null }),
      );
      await this.historyLog.record(manager, ctx, 'piggy_bank', bank.id, 'created');
      return this.get(ctx.workspaceId, bank.id, manager);
    });
  }

  async update(ctx: AuthContext, id: string, data: PiggyBankUpdateData): Promise<PiggyBankDetail> {
    return this.write(async (manager) => {
      const { bank } = await this.lock(manager, ctx.workspaceId, id);
      assertVersion(bank.version, data.version);
      const { version: _version, ...fields } = data;
      const changes = this.historyLog.diff(bank, fields);
      if (Object.keys(changes).length > 0) {
        Object.assign(bank, fields);
        await manager.save(bank);
        await this.historyLog.record(manager, ctx, 'piggy_bank', id, 'updated', changes);
      }
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  /** Só dá para guardar o que está livre na conta (saldo menos os cofrinhos dela). */
  async deposit(ctx: AuthContext, id: string, data: PiggyBankMoveData): Promise<PiggyBankDetail> {
    return this.write(async (manager) => {
      const { bank, account } = await this.lock(manager, ctx.workspaceId, id);
      assertActive(account);
      this.assertOpen(bank);
      const { availableCents } = await this.accounts.get(ctx.workspaceId, account.id, manager);
      if (data.amountCents > availableCents) {
        throw FinanceErrors.piggyBankDepositExceeds(availableCents);
      }
      await this.post(manager, bank, data.amountCents);
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  /** Permitido também em conta arquivada: só devolve o dinheiro ao saldo livre. */
  async withdraw(ctx: AuthContext, id: string, data: PiggyBankMoveData): Promise<PiggyBankDetail> {
    return this.write(async (manager) => {
      const { bank } = await this.lock(manager, ctx.workspaceId, id);
      this.assertOpen(bank);
      const { savedCents } = await this.get(ctx.workspaceId, id, manager);
      if (data.amountCents > savedCents) throw FinanceErrors.piggyBankWithdrawExceeds(savedCents);
      await this.post(manager, bank, -data.amountCents);
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  /** Encerrar resgata o que restar e preserva as movimentações (RN013). */
  async close(ctx: AuthContext, id: string): Promise<PiggyBankDetail> {
    return this.write(async (manager) => {
      const { bank } = await this.lock(manager, ctx.workspaceId, id);
      this.assertOpen(bank);
      const { savedCents } = await this.get(ctx.workspaceId, id, manager);
      if (savedCents > 0) await this.post(manager, bank, -savedCents);
      bank.closedAt = new Date();
      await manager.save(bank);
      await this.historyLog.record(manager, ctx, 'piggy_bank', id, 'piggy_bank_closed', {
        amountCents: savedCents,
      });
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  async reopen(ctx: AuthContext, id: string): Promise<PiggyBankDetail> {
    return this.write(async (manager) => {
      const { bank, account } = await this.lock(manager, ctx.workspaceId, id);
      assertActive(account);
      if (bank.closedAt) {
        bank.closedAt = null;
        await manager.save(bank);
        await this.historyLog.record(manager, ctx, 'piggy_bank', id, 'piggy_bank_reopened');
      }
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  async remove(ctx: AuthContext, id: string): Promise<void> {
    await this.write(async (manager) => {
      await this.lock(manager, ctx.workspaceId, id);
      const { hasEntries } = await this.get(ctx.workspaceId, id, manager);
      if (hasEntries) throw FinanceErrors.piggyBankHasEntries();
      await manager.delete(PiggyBank, { id, workspaceId: ctx.workspaceId });
    });
  }

  history(ctx: AuthContext, id: string): Promise<HistoryEvent[]> {
    return this.dataSource.transaction(async (manager) => {
      await this.get(ctx.workspaceId, id, manager);
      return this.historyLog.list(manager, ctx.workspaceId, 'piggy_bank', id);
    });
  }

  private assertOpen(bank: PiggyBank): void {
    if (bank.closedAt) {
      throw FinanceErrors.invalidState('Este cofrinho está encerrado. Reabra-o para usar de novo.');
    }
  }

  private async post(manager: EntityManager, bank: PiggyBank, amountCents: number): Promise<void> {
    await manager.save(
      manager.create(PiggyBankEntry, {
        workspaceId: bank.workspaceId,
        piggyBankId: bank.id,
        amountCents,
        entryDate: today(),
      }),
    );
  }

  /**
   * Trava a conta e depois o cofrinho, sempre nesta ordem: o valor livre é da conta, então dois
   * cofrinhos dela não podem guardar o mesmo dinheiro ao mesmo tempo. O vínculo nunca muda.
   */
  private async lock(
    manager: EntityManager,
    workspaceId: string,
    id: string,
  ): Promise<{ bank: PiggyBank; account: Account }> {
    const found = await manager.findOneBy(PiggyBank, { id, workspaceId });
    if (!found) throw FinanceErrors.notFoundMasculine('Cofrinho');
    const account = await this.accounts.load(manager, workspaceId, found.accountId, true);
    const bank = await manager.findOne(PiggyBank, {
      where: { id, workspaceId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!bank) throw FinanceErrors.notFoundMasculine('Cofrinho');
    return { bank, account };
  }

  private async query(
    manager: EntityManager,
    workspaceId: string,
    filter: { id?: string; accountId?: string },
  ): Promise<PiggyBankDto[]> {
    const rows: PiggyBankRow[] = await manager.query(
      `SELECT b.id, ${accountRefJson('a')} AS account, b.name, b.target_cents, b.color, b.icon,
              b.closed_at IS NOT NULL AS closed, b.version,
              COALESCE(SUM(e.amount_cents), 0) AS saved, COUNT(e.id) > 0 AS has_entries
         FROM piggy_banks b
         JOIN accounts a ON a.id = b.account_id
         LEFT JOIN piggy_bank_entries e ON e.piggy_bank_id = b.id
        WHERE b.workspace_id = $1
          AND ($2::uuid IS NULL OR b.id = $2)
          AND ($3::uuid IS NULL OR b.account_id = $3)
        GROUP BY b.id, a.id
        ORDER BY b.closed_at IS NOT NULL, lower(b.name), b.id`,
      [workspaceId, filter.id ?? null, filter.accountId ?? null],
    );
    return rows.map((row) => {
      const savedCents = toCents(row.saved);
      const targetCents = row.target_cents === null ? null : toCents(row.target_cents);
      return {
        id: row.id,
        account: row.account,
        name: row.name,
        targetCents,
        color: row.color,
        icon: row.icon,
        closed: row.closed,
        savedCents,
        // Parte inteira, para não mostrar 100% antes da hora (mesma regra da ADR-056).
        percent:
          targetCents === null ? null : Number((BigInt(savedCents) * 100n) / BigInt(targetCents)),
        missingCents: targetCents === null ? null : Math.max(0, targetCents - savedCents),
        hasEntries: row.has_entries,
        version: row.version,
      };
    });
  }

  private async write<T>(work: (manager: EntityManager) => Promise<T>): Promise<T> {
    try {
      return await this.dataSource.transaction(work);
    } catch (error) {
      if (isUniqueViolation(error, 'piggy_banks_name_unique')) {
        throw FinanceErrors.piggyBankNameInUse();
      }
      throw error;
    }
  }
}
