import { Injectable } from '@nestjs/common';
import {
  invoiceAtOrdinalAfter,
  invoiceForDate,
  invoiceOrdinalAfter,
  splitInstallments,
  type AccountRef,
  type Card as CardDto,
  type CardCreateData,
  type CardList,
  type CardSchedule,
  type CardScheduleQuery,
  type CardUpdateData,
  type CycleChangeScope,
  type HistoryEvent,
} from '@opelaris/shared';
import { DataSource, MoreThan, type EntityManager } from 'typeorm';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { Account, CardCycle, CreditCard, Invoice } from './entities.js';
import { assertVersion, today } from './finance-dates.js';
import { FinanceErrors } from './finance-errors.js';
import { HistoryService } from './history.service.js';
import { InvoiceBook } from './invoice-book.service.js';
import { toCents } from './money.js';
import { accountRefJson, isUniqueViolation } from './sql.js';

interface CardRow {
  id: string;
  name: string;
  institution: string | null;
  brand: CardDto['brand'];
  limit_cents: string;
  closing_day: number;
  due_day: number;
  color: CardDto['color'];
  icon: CardDto['icon'];
  description: string | null;
  archived: boolean;
  default_account: AccountRef | null;
  has_history: boolean;
  version: number;
}

/** Cartões de crédito (LR007): cadastro, ciclo, limite e prévia de parcelas. */
@Injectable()
export class CardsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly book: InvoiceBook,
    private readonly historyLog: HistoryService,
  ) {}

  async list(workspaceId: string): Promise<CardList> {
    const items = await this.query(this.dataSource.manager, workspaceId);
    const active = items.filter((card) => !card.archived);
    const limitCents = active.reduce((sum, card) => sum + card.limitCents, 0);
    const usedCents = active.reduce((sum, card) => sum + card.usedCents, 0);
    return { items, totals: { limitCents, usedCents, availableCents: limitCents - usedCents } };
  }

  async get(workspaceId: string, id: string, manager = this.dataSource.manager): Promise<CardDto> {
    const [card] = await this.query(manager, workspaceId, id);
    if (!card) throw FinanceErrors.notFoundMasculine('Cartão');
    return card;
  }

  async create(ctx: AuthContext, data: CardCreateData): Promise<CardDto> {
    return this.write(async (manager) => {
      await this.assertDefaultAccount(manager, ctx.workspaceId, data.defaultAccountId);
      const card = await manager.save(
        manager.create(CreditCard, { ...data, workspaceId: ctx.workspaceId, archivedAt: null }),
      );
      await manager.save(
        manager.create(CardCycle, {
          workspaceId: ctx.workspaceId,
          cardId: card.id,
          closingDay: data.closingDay,
          dueDay: data.dueDay,
          appliesAfter: null,
        }),
      );
      await this.historyLog.record(manager, ctx, 'card', card.id, 'created');
      return this.get(ctx.workspaceId, card.id, manager);
    });
  }

  async update(ctx: AuthContext, id: string, data: CardUpdateData): Promise<CardDto> {
    return this.write(async (manager) => {
      const card = await this.book.lockCard(manager, ctx.workspaceId, id);
      assertVersion(card.version, data.version);
      await this.assertDefaultAccount(manager, ctx.workspaceId, data.defaultAccountId);
      const { version: _version, cycleChange, ...fields } = data;
      const cycleChanged = fields.closingDay !== card.closingDay || fields.dueDay !== card.dueDay;
      if (cycleChanged && !cycleChange) throw FinanceErrors.cycleChangeRequired();

      const changes = this.historyLog.diff(card, fields);
      if (Object.keys(changes).length > 0) {
        Object.assign(card, fields);
        await manager.save(card);
        await this.historyLog.record(manager, ctx, 'card', id, 'updated', changes);
      }
      if (cycleChanged && cycleChange) {
        await this.changeCycle(manager, ctx, card, cycleChange);
      }
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  async setArchived(ctx: AuthContext, id: string, archived: boolean): Promise<CardDto> {
    return this.write(async (manager) => {
      const card = await this.book.lockCard(manager, ctx.workspaceId, id);
      if (Boolean(card.archivedAt) !== archived) {
        card.archivedAt = archived ? new Date() : null;
        await manager.save(card);
        await this.historyLog.record(
          manager,
          ctx,
          'card',
          id,
          archived ? 'archived' : 'unarchived',
        );
      }
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  /** RF070: só sem histórico (compras ou faturas); caso contrário, arquivar. */
  async remove(ctx: AuthContext, id: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await this.book.lockCard(manager, ctx.workspaceId, id);
      const [row]: { has: boolean }[] = await manager.query(
        `SELECT EXISTS (SELECT 1 FROM purchases WHERE card_id = $1)
             OR EXISTS (SELECT 1 FROM invoices WHERE card_id = $1) AS has`,
        [id],
      );
      if (row?.has) throw FinanceErrors.cardHasHistory();
      await manager.delete(CreditCard, { id, workspaceId: ctx.workspaceId });
    });
  }

  history(ctx: AuthContext, id: string): Promise<HistoryEvent[]> {
    return this.dataSource.transaction(async (manager) => {
      await this.get(ctx.workspaceId, id, manager);
      return this.historyLog.list(manager, ctx.workspaceId, 'card', id);
    });
  }

  /** Prévia do formulário de compra: faturas de cada parcela, limite e Q-18. */
  async schedule(workspaceId: string, id: string, query: CardScheduleQuery): Promise<CardSchedule> {
    const manager = this.dataSource.manager;
    const card = await this.get(workspaceId, id, manager);
    const segments = await this.book.segments(manager, id);
    const dates = this.book.scheduleFor(segments, query.date, query.installments);
    const amounts =
      query.totalCents >= query.installments
        ? splitInstallments(query.totalCents, query.installments)
        : dates.map(() => 0);
    const now = today();
    return {
      installments: dates.map((item, index) => ({
        number: index + 1,
        amountCents: amounts[index] ?? 0,
        closingDate: item.closingDate,
        dueDate: item.dueDate,
      })),
      suggestedPaidOutside: dates.filter((item) => item.dueDate < now).length,
      availableCents: card.availableCents,
    };
  }

  /**
   * Q-16 / RN023: novo segmento de ciclo. "current" vale para os fechamentos depois de hoje
   * (a fatura aberta muda); "next" vale depois do fechamento da fatura aberta. Faturas
   * fechadas nunca mudam. Faturas abertas/futuras mantêm a posição na sequência (encargos,
   * créditos e pagamentos vão junto) e as parcelas são recalculadas pelo novo ciclo.
   */
  private async changeCycle(
    manager: EntityManager,
    ctx: AuthContext,
    card: CreditCard,
    scope: CycleChangeScope,
  ): Promise<void> {
    const previous = await this.book.segments(manager, card.id);
    const now = today();
    const after = scope === 'current' ? now : invoiceForDate(previous, now).closingDate;

    await manager.query('DELETE FROM card_cycles WHERE card_id = $1 AND applies_after >= $2', [
      card.id,
      after,
    ]);
    await manager.save(
      manager.create(CardCycle, {
        workspaceId: card.workspaceId,
        cardId: card.id,
        closingDay: card.closingDay,
        dueDay: card.dueDay,
        appliesAfter: after,
      }),
    );
    const updated = await this.book.segments(manager, card.id);

    // 1. Faturas não fixadas recebem as datas da mesma posição no novo ciclo.
    const movable = await manager.find(Invoice, {
      where: { cardId: card.id, closingDate: MoreThan(after) },
      order: { closingDate: 'ASC' },
    });
    const kept = new Map<string, Invoice>();
    for (const invoice of movable) {
      const ordinal = invoiceOrdinalAfter(previous, after, invoice.closingDate);
      const dates = invoiceAtOrdinalAfter(updated, after, ordinal);
      const twin = kept.get(dates.closingDate);
      if (twin) {
        await manager.query('UPDATE invoice_items SET invoice_id = $1 WHERE invoice_id = $2', [
          twin.id,
          invoice.id,
        ]);
        await manager.query('UPDATE invoice_payments SET invoice_id = $1 WHERE invoice_id = $2', [
          twin.id,
          invoice.id,
        ]);
        await manager.delete(Invoice, { id: invoice.id });
        continue;
      }
      invoice.closingDate = dates.closingDate;
      invoice.dueDate = dates.dueDate;
      await manager.save(invoice);
      kept.set(dates.closingDate, invoice);
    }

    // 2. Parcelas nessas faturas voltam para a fatura que o novo ciclo indica
    //    (antecipadas ficam onde a antecipação as colocou).
    const ids = [...kept.values()].map((invoice) => invoice.id);
    if (ids.length > 0) {
      const items: {
        id: string;
        invoice_id: string;
        installment_number: number;
        purchase_date: string;
      }[] = await manager.query(
        `SELECT it.id, it.invoice_id, it.installment_number, p.purchase_date
           FROM invoice_items it JOIN purchases p ON p.id = it.purchase_id
          WHERE it.invoice_id = ANY($1) AND it.kind = 'installment' AND it.anticipated_at IS NULL`,
        [ids],
      );
      for (const item of items) {
        const schedule = this.book.scheduleFor(
          updated,
          item.purchase_date,
          item.installment_number,
        );
        const dates = schedule.at(-1);
        if (!dates) continue;
        const target = await this.book.ensureInvoice(manager, card, dates);
        if (target.id !== item.invoice_id) {
          await manager.query('UPDATE invoice_items SET invoice_id = $1 WHERE id = $2', [
            target.id,
            item.id,
          ]);
        }
      }
    }
    await this.book.pruneEmpty(manager, card.id);
    await this.historyLog.record(manager, ctx, 'card', card.id, 'cycle_changed', {
      scope,
      closingDay: card.closingDay,
      dueDay: card.dueDay,
    });
  }

  private async assertDefaultAccount(
    manager: EntityManager,
    workspaceId: string,
    accountId: string | null,
  ): Promise<void> {
    if (!accountId) return;
    const account = await manager.findOne(Account, { where: { id: accountId, workspaceId } });
    if (!account) throw FinanceErrors.defaultAccountInvalid();
  }

  private async query(
    manager: EntityManager,
    workspaceId: string,
    id?: string,
  ): Promise<CardDto[]> {
    const rows: CardRow[] = await manager.query(
      `SELECT c.id, c.name, c.institution, c.brand, c.limit_cents, c.closing_day, c.due_day,
              c.color, c.icon, c.description, c.archived_at IS NOT NULL AS archived, c.version,
              CASE WHEN a.id IS NULL THEN NULL ELSE ${accountRefJson('a')} END AS default_account,
              (EXISTS (SELECT 1 FROM purchases p WHERE p.card_id = c.id)
                OR EXISTS (SELECT 1 FROM invoices i WHERE i.card_id = c.id)) AS has_history
         FROM credit_cards c
         LEFT JOIN accounts a ON a.id = c.default_account_id
        WHERE c.workspace_id = $1 AND ($2::uuid IS NULL OR c.id = $2)
        ORDER BY c.archived_at IS NOT NULL, lower(c.name)`,
      [workspaceId, id ?? null],
    );
    const ids = rows.map((row) => row.id);
    const segments = await this.book.segmentsByCard(manager, ids);
    const summaries = await this.book.summaries(manager, workspaceId, ids);
    return rows.map((row) => {
      const persisted = summaries.get(row.id) ?? [];
      const limitCents = toCents(row.limit_cents);
      const usedCents = this.book.usedCents(persisted);
      const current = this.book.summaryFor(
        row.id,
        this.book.currentDates(segments.get(row.id) ?? []),
        persisted,
      );
      return {
        id: row.id,
        name: row.name,
        institution: row.institution,
        brand: row.brand,
        limitCents,
        closingDay: row.closing_day,
        dueDay: row.due_day,
        bestPurchaseDay: row.closing_day,
        defaultAccount: row.default_account,
        color: row.color,
        icon: row.icon,
        description: row.description,
        archived: row.archived,
        usedCents,
        availableCents: limitCents - usedCents,
        currentInvoice: current,
        overdueInvoices: persisted.filter((item) => item.overdue).length,
        hasHistory: row.has_history,
        version: row.version,
      };
    });
  }

  private async write<T>(work: (manager: EntityManager) => Promise<T>): Promise<T> {
    try {
      return await this.dataSource.transaction(work);
    } catch (error) {
      if (isUniqueViolation(error, 'credit_cards_name_unique')) throw FinanceErrors.cardNameInUse();
      throw error;
    }
  }
}
