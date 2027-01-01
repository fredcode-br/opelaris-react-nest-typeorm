import { Injectable } from '@nestjs/common';
import {
  splitInstallments,
  sumCents,
  type CardRef,
  type CategoryRef,
  type HistoryEvent,
  type InstallmentStatus,
  type InvoiceSummary,
  type PersonRef,
  type Purchase as PurchaseDto,
  type PurchaseAnticipateData,
  type PurchaseCreateData,
  type PurchaseDetail,
  type PurchaseInstallmentsData,
  type PurchaseList,
  type PurchaseListQuery,
  type PurchaseRefundData,
  type PurchaseUpdateData,
} from '@opelaris/shared';
import { DataSource, In, type EntityManager } from 'typeorm';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { CategoriesService } from './categories.service.js';
import { CreditCard, InvoiceItem, Purchase } from './entities.js';
import { assertVersion, today } from './finance-dates.js';
import { FinanceErrors } from './finance-errors.js';
import { HistoryService } from './history.service.js';
import { InvoiceBook } from './invoice-book.service.js';
import { toCents } from './money.js';
import { PeopleService } from './people.service.js';
import { ReceivablesService } from './receivables.service.js';
import { cardRefJson, categoryRefJson, escapeLike, personRefJson, SqlParams } from './sql.js';

interface PurchaseRow {
  id: string;
  card_id: string;
  card: CardRef;
  category: CategoryRef;
  person: PersonRef | null;
  description: string;
  total_cents: string;
  purchase_date: string;
  installments_count: number;
  paid_outside_count: number;
  notes: string | null;
  status: PurchaseDto['status'];
  recurrence_id: string | null;
  version: number;
  total?: string;
}

interface ItemRow {
  id: string;
  purchase_id: string;
  kind: 'installment' | 'credit';
  invoice_id: string | null;
  installment_number: number | null;
  amount_cents: string;
  description: string;
  anticipated: boolean;
}

/** Campos que só mudam enquanto nenhuma parcela foi faturada (Q-17). */
const STRUCTURAL_FIELDS = [
  'cardId',
  'totalCents',
  'date',
  'installments',
  'paidOutsideCount',
] as const;

/** Compras no cartão e parcelamentos (LR007, LR009). Nunca tocam no saldo das contas (RN002). */
@Injectable()
export class PurchasesService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly book: InvoiceBook,
    private readonly categories: CategoriesService,
    private readonly people: PeopleService,
    private readonly receivables: ReceivablesService,
    private readonly historyLog: HistoryService,
  ) {}

  async list(workspaceId: string, query: PurchaseListQuery): Promise<PurchaseList> {
    const params = new SqlParams();
    const where = [`p.workspace_id = ${params.add(workspaceId)}`];
    if (query.cardId) where.push(`p.card_id = ${params.add(query.cardId)}`);
    if (query.from) where.push(`p.purchase_date >= ${params.add(query.from)}`);
    if (query.to) where.push(`p.purchase_date <= ${params.add(query.to)}`);
    if (query.categoryId) {
      const category = params.add(query.categoryId);
      where.push(`(c.id = ${category} OR c.parent_id = ${category})`);
    }
    if (query.status) where.push(`p.status = ${params.add(query.status)}`);
    if (query.minCents !== undefined) where.push(`p.total_cents >= ${params.add(query.minCents)}`);
    if (query.maxCents !== undefined) where.push(`p.total_cents <= ${params.add(query.maxCents)}`);
    if (query.q) {
      const term = params.add(`%${escapeLike(query.q)}%`);
      where.push(`(p.description ILIKE ${term} OR p.notes ILIKE ${term})`);
    }
    const limit = params.add(query.pageSize);
    const offset = params.add((query.page - 1) * query.pageSize);
    const rows = await this.select(
      this.dataSource.manager,
      `WHERE ${where.join(' AND ')}
       ORDER BY p.purchase_date DESC, p.created_at DESC, p.id DESC
       LIMIT ${limit} OFFSET ${offset}`,
      params.values,
    );
    const details = await this.build(this.dataSource.manager, workspaceId, rows);
    return {
      items: details.map(({ installments: _i, credits: _c, ...purchase }) => purchase),
      page: query.page,
      pageSize: query.pageSize,
      total: toCents(rows[0]?.total ?? 0),
    };
  }

  async get(
    workspaceId: string,
    id: string,
    manager = this.dataSource.manager,
  ): Promise<PurchaseDetail> {
    const rows = await this.select(manager, 'WHERE p.workspace_id = $1 AND p.id = $2', [
      workspaceId,
      id,
    ]);
    const [detail] = await this.build(manager, workspaceId, rows);
    if (!detail) throw FinanceErrors.notFound('Compra');
    return detail;
  }

  /** UC004: valida, divide (RN007/RN025), posiciona nos ciclos e compromete o limite (RF087). */
  async create(ctx: AuthContext, data: PurchaseCreateData): Promise<PurchaseDetail> {
    return this.dataSource.transaction(async (manager) => {
      const card = await this.book.lockCard(manager, ctx.workspaceId, data.cardId);
      await this.assertPurchase(manager, ctx.workspaceId, card, data);
      const amounts = splitInstallments(data.totalCents, data.installments);
      await this.assertLimit(manager, card, amounts, data.paidOutsideCount, data.confirmOverLimit);
      await this.assertPerson(manager, ctx.workspaceId, data.personId);

      const purchase = await manager.save(
        manager.create(Purchase, {
          workspaceId: ctx.workspaceId,
          cardId: card.id,
          categoryId: data.categoryId,
          description: data.description,
          totalCents: data.totalCents,
          date: data.date,
          installments: data.installments,
          paidOutsideCount: data.paidOutsideCount,
          notes: data.notes,
          personId: data.personId,
          status: 'active',
          canceledAt: null,
        }),
      );
      const segments = await this.book.segments(manager, card.id);
      await this.book.placeInstallments(
        manager,
        card,
        segments,
        purchase,
        amounts,
        data.paidOutsideCount,
      );
      await this.receivables.sync(manager, ctx, card.id);
      await this.historyLog.record(manager, ctx, 'purchase', purchase.id, 'created');
      return this.get(ctx.workspaceId, purchase.id, manager);
    });
  }

  /**
   * Q-17 / RF090: com parcela em fatura fechada ou paga (ou crédito/antecipação), só
   * descrição, categoria, pessoa e observações mudam. Sem isso, a compra é refeita por inteiro.
   */
  async update(ctx: AuthContext, id: string, data: PurchaseUpdateData): Promise<PurchaseDetail> {
    return this.dataSource.transaction(async (manager) => {
      const current = await this.loadPurchase(manager, ctx.workspaceId, id);
      const cards = await this.lockCards(manager, ctx.workspaceId, [current.cardId, data.cardId]);
      const purchase = await this.loadPurchase(manager, ctx.workspaceId, id, true);
      assertVersion(purchase.version, data.version);
      if (purchase.status === 'canceled') {
        throw FinanceErrors.invalidState('Compra cancelada não pode ser alterada.');
      }
      const { version: _version, confirmOverLimit, ...fields } = data;
      const changes = this.historyLog.diff(purchase, fields);
      const structural = STRUCTURAL_FIELDS.some((field) => field in changes);
      if (Object.keys(changes).length === 0) return this.get(ctx.workspaceId, id, manager);

      if ('personId' in changes) {
        await this.assertPerson(manager, ctx.workspaceId, data.personId);
      }
      if (structural) {
        const detail = await this.get(ctx.workspaceId, id, manager);
        if (detail.locked) throw FinanceErrors.purchaseLocked();
        const card = cards.get(data.cardId);
        if (!card) throw FinanceErrors.notFoundMasculine('Cartão');
        await this.assertPurchase(manager, ctx.workspaceId, card, data);
        await manager.delete(InvoiceItem, { purchaseId: id, kind: 'installment' });
        // Mudar só data ou cartão mantém os valores ajustados à mão (Q-37).
        const amounts =
          'totalCents' in changes || 'installments' in changes
            ? splitInstallments(data.totalCents, data.installments)
            : detail.installments.map((item) => item.amountCents);
        await this.assertLimit(manager, card, amounts, data.paidOutsideCount, confirmOverLimit);
        Object.assign(purchase, fields);
        await manager.save(purchase);
        const segments = await this.book.segments(manager, card.id);
        await this.book.placeInstallments(
          manager,
          card,
          segments,
          purchase,
          amounts,
          data.paidOutsideCount,
        );
        for (const cardId of cards.keys()) await this.book.pruneEmpty(manager, cardId);
      } else {
        if ('categoryId' in changes) {
          await this.categories.assertUsable(manager, ctx.workspaceId, data.categoryId, 'expense');
        }
        Object.assign(purchase, fields);
        await manager.save(purchase);
        // Parcelas e créditos da compra seguem a categoria e a descrição.
        await manager.query(
          `UPDATE invoice_items SET category_id = $1,
                  description = CASE WHEN kind = 'installment' THEN $2 ELSE description END
            WHERE purchase_id = $3`,
          [purchase.categoryId, purchase.description, id],
        );
      }
      for (const cardId of cards.keys()) await this.receivables.sync(manager, ctx, cardId);
      await this.historyLog.record(manager, ctx, 'purchase', id, 'updated', changes);
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  /**
   * Q-37: o banco pode pôr os centavos em outra parcela. O total não muda, e parcela em
   * fatura fechada ou com pagamento fica como está.
   */
  async adjustInstallments(
    ctx: AuthContext,
    id: string,
    data: PurchaseInstallmentsData,
  ): Promise<PurchaseDetail> {
    return this.dataSource.transaction(async (manager) => {
      const { card, purchase } = await this.lockPurchase(manager, ctx.workspaceId, id);
      assertVersion(purchase.version, data.version);
      this.assertActive(purchase);
      const { installments } = await this.get(ctx.workspaceId, id, manager);
      const sum = sumCents(data.amounts);
      if (data.amounts.length !== installments.length || sum !== purchase.totalCents) {
        throw FinanceErrors.installmentsSumMismatch(purchase.totalCents, sum);
      }
      const changes = installments.flatMap((item, index) => {
        const to = data.amounts[index] ?? item.amountCents;
        return to === item.amountCents ? [] : [{ item, to }];
      });
      if (changes.length === 0) return this.get(ctx.workspaceId, id, manager);
      const fixed = changes.find(({ item }) => !item.adjustable);
      if (fixed) throw FinanceErrors.installmentLocked(fixed.item.number);

      for (const { item, to } of changes) {
        await manager.update(InvoiceItem, { id: item.id }, { amountCents: to });
      }
      // As parcelas ficam em outra tabela: a versão da compra sobe à mão (RN011).
      await manager.query(
        'UPDATE purchases SET version = version + 1, updated_at = now() WHERE id = $1',
        [id],
      );
      await this.receivables.sync(manager, ctx, card.id);
      await this.historyLog.record(manager, ctx, 'purchase', id, 'installments_adjusted', {
        installments: changes.map(({ item, to }) => ({
          number: item.number,
          from: item.amountCents,
          to,
        })),
      });
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  /** RF091 / RN025: estorno parcial vira crédito vinculado na próxima fatura aberta. */
  async refund(ctx: AuthContext, id: string, data: PurchaseRefundData): Promise<PurchaseDetail> {
    return this.dataSource.transaction(async (manager) => {
      const { card, purchase } = await this.lockPurchase(manager, ctx.workspaceId, id);
      this.assertActive(purchase);
      const credited = await this.creditedCents(manager, id);
      const max = purchase.totalCents - credited;
      if (data.amountCents > max) throw FinanceErrors.refundExceeds(max);
      const segments = await this.book.segments(manager, card.id);
      const target = await this.book.creditTarget(manager, card, segments);
      await this.addCredit(manager, card, purchase, target.id, data.amountCents, 'Estorno');
      await this.receivables.sync(manager, ctx, card.id);
      await this.historyLog.record(manager, ctx, 'purchase', id, 'refunded', {
        amountCents: data.amountCents,
        dueDate: target.dueDate,
      });
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  /**
   * RF091 (total) / L-4 / RN013: parcelas e créditos (estornos, descontos) ainda em faturas
   * abertas ou futuras saem; o que já foi faturado vira crédito na próxima fatura aberta. No
   * fim, a compra soma zero nas faturas (Q-38). Histórico mantido.
   */
  async cancel(ctx: AuthContext, id: string): Promise<PurchaseDetail> {
    return this.dataSource.transaction(async (manager) => {
      const { card, purchase } = await this.lockPurchase(manager, ctx.workspaceId, id);
      this.assertActive(purchase);
      const detail = await this.get(ctx.workspaceId, id, manager);
      const [persisted = []] = (
        await this.book.summaries(manager, ctx.workspaceId, [card.id])
      ).values();
      const lockedInvoices = new Set(
        persisted.filter((invoice) => invoice.locked).map((invoice) => invoice.id),
      );
      // Parcelas em faturas ainda não fechadas nem pagas saem; as demais viram crédito.
      const inInvoices = detail.installments.filter((item) => item.invoiceId);
      const isLocked = (item: { invoiceId: string | null }) => lockedInvoices.has(item.invoiceId);
      const open = inInvoices.filter((item) => !isLocked(item));
      // Créditos são negativos: o saldo é o que já foi faturado menos o que já foi devolvido.
      const billedCents = sumCents(
        [...inInvoices, ...detail.credits].filter(isLocked).map((item) => item.amountCents),
      );
      const creditCents = Math.max(0, billedCents);

      // Estorno já faturado maior que as parcelas faturadas: as próximas parcelas que ele já
      // cobriu ficam, senão a diferença sobraria como crédito.
      let coveredCents = Math.max(0, -billedCents);
      const removable: string[] = [];
      for (const item of open) {
        const keptCents = Math.min(item.amountCents, coveredCents);
        coveredCents -= keptCents;
        if (keptCents === 0) removable.push(item.id);
        else if (keptCents < item.amountCents) {
          await manager.update(InvoiceItem, { id: item.id }, { amountCents: keptCents });
        }
      }
      const openCredits = detail.credits.filter((item) => !isLocked(item));
      const removedIds = [...removable, ...openCredits.map((item) => item.id)];
      if (removedIds.length > 0) await manager.delete(InvoiceItem, { id: In(removedIds) });
      let dueDate: string | null = null;
      if (creditCents > 0) {
        const segments = await this.book.segments(manager, card.id);
        const target = await this.book.creditTarget(manager, card, segments);
        await this.addCredit(manager, card, purchase, target.id, creditCents, 'Cancelamento');
        dueDate = target.dueDate;
      }
      purchase.status = 'canceled';
      purchase.canceledAt = new Date();
      await manager.save(purchase);
      await this.book.pruneEmpty(manager, card.id);
      await this.receivables.sync(manager, ctx, card.id);
      await this.historyLog.record(manager, ctx, 'purchase', id, 'purchase_canceled', {
        creditCents,
        dueDate,
        removedInstallments: removable.length,
        removedCreditCents: -sumCents(openCredits.map((item) => item.amountCents)),
      });
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  /**
   * RF092 / L-5: antecipação feita na instituição. As últimas parcelas futuras vão para a
   * fatura aberta; o desconto, se houver, entra como crédito vinculado na mesma fatura.
   * Parcela em fatura futura que já tem pagamento não sai de lá (Q-39).
   */
  async anticipate(
    ctx: AuthContext,
    id: string,
    data: PurchaseAnticipateData,
  ): Promise<PurchaseDetail> {
    return this.dataSource.transaction(async (manager) => {
      const { card, purchase } = await this.lockPurchase(manager, ctx.workspaceId, id);
      this.assertActive(purchase);
      const detail = await this.get(ctx.workspaceId, id, manager);
      const future = detail.installments
        .filter((item) => item.status === 'future' && item.adjustable)
        .sort((a, b) => b.number - a.number);
      if (data.count > future.length) throw FinanceErrors.anticipateExceeds(future.length);
      const chosen = future.slice(0, data.count);
      const movedCents = chosen.reduce((sum, item) => sum + item.amountCents, 0);
      if (data.discountCents > movedCents) throw FinanceErrors.discountExceeds(movedCents);

      const segments = await this.book.segments(manager, card.id);
      const target = await this.book.ensureInvoice(manager, card, this.book.currentDates(segments));
      await manager.query(
        'UPDATE invoice_items SET invoice_id = $1, anticipated_at = now() WHERE id = ANY($2)',
        [target.id, chosen.map((item) => item.id)],
      );
      if (data.discountCents > 0) {
        await this.addCredit(
          manager,
          card,
          purchase,
          target.id,
          data.discountCents,
          'Desconto de antecipação',
        );
      }
      await this.book.pruneEmpty(manager, card.id);
      await this.receivables.sync(manager, ctx, card.id);
      await this.historyLog.record(manager, ctx, 'purchase', id, 'anticipated', {
        count: data.count,
        discountCents: data.discountCents,
        dueDate: target.dueDate,
      });
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  history(ctx: AuthContext, id: string): Promise<HistoryEvent[]> {
    return this.dataSource.transaction(async (manager) => {
      await this.loadPurchase(manager, ctx.workspaceId, id);
      return this.historyLog.list(manager, ctx.workspaceId, 'purchase', id);
    });
  }

  private async assertPurchase(
    manager: EntityManager,
    workspaceId: string,
    card: CreditCard,
    data: Pick<PurchaseCreateData, 'date' | 'categoryId'>,
  ): Promise<void> {
    if (card.archivedAt) throw FinanceErrors.cardArchived(card.name);
    if (data.date > today()) throw FinanceErrors.purchaseDateInFuture();
    await this.categories.assertUsable(manager, workspaceId, data.categoryId, 'expense');
  }

  /** Pessoa do mesmo ambiente e, havendo pessoa, uma conta para receber dela (Q-32). */
  private async assertPerson(
    manager: EntityManager,
    workspaceId: string,
    personId: string | null,
  ): Promise<void> {
    await this.people.assertUsable(manager, workspaceId, personId);
    if (personId) await this.receivables.assertAccount(manager, workspaceId);
  }

  /** UC004: só as parcelas que vão para faturas ocupam o limite. */
  private assertLimit(
    manager: EntityManager,
    card: CreditCard,
    amounts: readonly number[],
    paidOutside: number,
    confirmed: boolean,
  ): Promise<void> {
    const needed = amounts.slice(paidOutside).reduce((sum, value) => sum + value, 0);
    return this.book.assertLimit(manager, card, needed, confirmed);
  }

  private assertActive(purchase: Purchase): void {
    if (purchase.status === 'canceled') {
      throw FinanceErrors.invalidState('Esta compra já foi cancelada.');
    }
  }

  private async addCredit(
    manager: EntityManager,
    card: CreditCard,
    purchase: Purchase,
    invoiceId: string,
    amountCents: number,
    label: string,
  ): Promise<void> {
    await manager.save(
      manager.create(InvoiceItem, {
        workspaceId: card.workspaceId,
        cardId: card.id,
        invoiceId,
        kind: 'credit',
        purchaseId: purchase.id,
        installmentNumber: null,
        amountCents: -amountCents,
        categoryId: purchase.categoryId,
        description: `${label}: ${purchase.description}`.slice(0, 120),
        anticipatedAt: null,
      }),
    );
  }

  private async creditedCents(manager: EntityManager, purchaseId: string): Promise<number> {
    const [row]: { total: string }[] = await manager.query(
      "SELECT COALESCE(-SUM(amount_cents), 0) AS total FROM invoice_items WHERE purchase_id = $1 AND kind = 'credit'",
      [purchaseId],
    );
    return toCents(row?.total ?? 0);
  }

  private async loadPurchase(
    manager: EntityManager,
    workspaceId: string,
    id: string,
    lock = false,
  ): Promise<Purchase> {
    const purchase = await manager.findOne(Purchase, {
      where: { id, workspaceId },
      ...(lock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });
    if (!purchase) throw FinanceErrors.notFound('Compra');
    return purchase;
  }

  /** Trava cartão (primeiro, como em toda escrita de crédito) e depois a compra. */
  private async lockPurchase(
    manager: EntityManager,
    workspaceId: string,
    id: string,
  ): Promise<{ card: CreditCard; purchase: Purchase }> {
    const { cardId } = await this.loadPurchase(manager, workspaceId, id);
    const card = await this.book.lockCard(manager, workspaceId, cardId);
    const purchase = await this.loadPurchase(manager, workspaceId, id, true);
    return { card, purchase };
  }

  /** Trava cartões em ordem de id (evita impasse entre transações). */
  private async lockCards(
    manager: EntityManager,
    workspaceId: string,
    ids: string[],
  ): Promise<Map<string, CreditCard>> {
    const result = new Map<string, CreditCard>();
    for (const id of [...new Set(ids)].sort()) {
      result.set(id, await this.book.lockCard(manager, workspaceId, id));
    }
    return result;
  }

  private select(manager: EntityManager, tail: string, values: unknown[]): Promise<PurchaseRow[]> {
    return manager.query(
      `SELECT p.id, p.card_id, ${cardRefJson('cc')} AS card, ${categoryRefJson('c', 'pc')} AS category,
              ${personRefJson('pe')} AS person,
              p.description, p.total_cents, p.purchase_date, p.installments_count,
              p.paid_outside_count, p.notes, p.status, p.recurrence_id, p.version, COUNT(*) OVER () AS total
         FROM purchases p
         JOIN credit_cards cc ON cc.id = p.card_id
         JOIN categories c ON c.id = p.category_id
         LEFT JOIN categories pc ON pc.id = c.parent_id
         LEFT JOIN people pe ON pe.id = p.person_id
        ${tail}`,
      values,
    );
  }

  /** Monta compras com parcelas, créditos e números de RF093 a partir das faturas calculadas. */
  private async build(
    manager: EntityManager,
    workspaceId: string,
    rows: PurchaseRow[],
  ): Promise<PurchaseDetail[]> {
    if (rows.length === 0) return [];
    const items: ItemRow[] = await manager.query(
      `SELECT id, purchase_id, kind, invoice_id, installment_number, amount_cents, description,
              anticipated_at IS NOT NULL AS anticipated
         FROM invoice_items
        WHERE purchase_id = ANY($1)
        ORDER BY installment_number NULLS LAST, created_at`,
      [rows.map((row) => row.id)],
    );
    const cardIds = [...new Set(rows.map((row) => row.card_id))];
    const summaries = await this.book.summaries(manager, workspaceId, cardIds);
    const segments = await this.book.segmentsByCard(manager, cardIds);
    const invoices = new Map<string, InvoiceSummary>();
    for (const list of summaries.values()) {
      for (const item of list) if (item.id) invoices.set(item.id, item);
    }
    const currentClosing = new Map(
      cardIds.map((id) => [id, this.book.currentDates(segments.get(id) ?? []).closingDate]),
    );

    return rows.map((row) => {
      const own = items.filter((item) => item.purchase_id === row.id);
      const installments = own
        .filter((item) => item.kind === 'installment')
        .map((item) => {
          const invoice = item.invoice_id ? invoices.get(item.invoice_id) : undefined;
          return {
            id: item.id,
            number: item.installment_number ?? 0,
            amountCents: toCents(item.amount_cents),
            invoiceId: item.invoice_id,
            closingDate: invoice?.closingDate ?? null,
            dueDate: invoice?.dueDate ?? null,
            status: installmentStatus(invoice, currentClosing.get(row.card_id) ?? ''),
            anticipated: item.anticipated,
            adjustable: row.status === 'active' && !invoice?.locked,
          };
        });
      const credits = own.flatMap((item) =>
        item.kind === 'credit' && item.invoice_id
          ? [
              {
                id: item.id,
                description: item.description,
                amountCents: toCents(item.amount_cents),
                invoiceId: item.invoice_id,
                dueDate: invoices.get(item.invoice_id)?.dueDate ?? '',
              },
            ]
          : [],
      );
      const creditedCents = -credits.reduce((sum, item) => sum + item.amountCents, 0);
      const settled = installments.filter(
        (item) => item.status === 'paid' || item.status === 'paid_outside',
      );
      const settledCents = settled.reduce((sum, item) => sum + item.amountCents, 0);
      const openCents = installments
        .filter((item) => item.status !== 'paid' && item.status !== 'paid_outside')
        .reduce((sum, item) => sum + item.amountCents, 0);
      const locked =
        row.status === 'canceled' ||
        credits.length > 0 ||
        installments.some(
          (item) => item.anticipated || item.status === 'billed' || item.status === 'paid',
        ) ||
        installments.some((item) => item.invoiceId && invoices.get(item.invoiceId)?.locked);
      return {
        id: row.id,
        card: row.card,
        category: row.category,
        person: row.person,
        description: row.description,
        totalCents: toCents(row.total_cents),
        date: row.purchase_date,
        installmentsCount: row.installments_count,
        paidOutsideCount: row.paid_outside_count,
        notes: row.notes,
        status: row.status,
        creditedCents,
        settledCount: settled.length,
        settledCents,
        remainingCents: Math.max(0, openCents - creditedCents),
        locked,
        recurrenceId: row.recurrence_id,
        version: row.version,
        installments,
        credits,
      };
    });
  }
}

function installmentStatus(
  invoice: InvoiceSummary | undefined,
  currentClosing: string,
): InstallmentStatus {
  if (!invoice) return 'paid_outside';
  if (invoice.status === 'paid') return 'paid';
  if (invoice.locked && invoice.closingDate <= today()) return 'billed';
  if (invoice.closingDate <= currentClosing) return 'open';
  return 'future';
}
