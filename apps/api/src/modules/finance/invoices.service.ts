import { Injectable } from '@nestjs/common';
import type {
  AccountRef,
  CategoryRef,
  HistoryEvent,
  InvoiceAdjustmentCreateData,
  InvoiceChargeCreateData,
  InvoiceDetail,
  InvoiceItem as InvoiceItemDto,
  InvoicePayment as InvoicePaymentDto,
  InvoicePaymentCreateData,
  InvoiceSummary,
  PersonRef,
} from '@opelaris/shared';
import { DataSource, type EntityManager } from 'typeorm';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { AccountsService } from './accounts.service.js';
import { CategoriesService } from './categories.service.js';
import { Category, Invoice, InvoiceItem, InvoicePayment } from './entities.js';
import { assertActive, assertEffectiveDate } from './finance-dates.js';
import { FinanceErrors } from './finance-errors.js';
import { HistoryService } from './history.service.js';
import { InvoiceBook } from './invoice-book.service.js';
import { LedgerService } from './ledger.service.js';
import { toCents } from './money.js';
import { accountRefJson, cardRefJson, categoryRefJson, personRefJson } from './sql.js';

/** Faturas (LR008): consulta, pagamento, estorno de pagamento e encargos. */
@Injectable()
export class InvoicesService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly book: InvoiceBook,
    private readonly accounts: AccountsService,
    private readonly categories: CategoriesService,
    private readonly ledger: LedgerService,
    private readonly historyLog: HistoryService,
  ) {}

  /** RF076: anteriores, atual e futuras. A atual aparece mesmo sem itens. */
  async listForCard(workspaceId: string, cardId: string): Promise<InvoiceSummary[]> {
    const manager = this.dataSource.manager;
    const [card] = await manager.query(
      'SELECT id FROM credit_cards WHERE id = $1 AND workspace_id = $2',
      [cardId, workspaceId],
    );
    if (!card) throw FinanceErrors.notFoundMasculine('Cartão');
    const [persisted = []] = (await this.book.summaries(manager, workspaceId, [cardId])).values();
    const segments = await this.book.segments(manager, cardId);
    const current = this.book.summaryFor(cardId, this.book.currentDates(segments), persisted);
    const list = current.id ? persisted : [...persisted, current];
    return list.sort((a, b) => (a.closingDate < b.closingDate ? -1 : 1));
  }

  /** RF082: compras, parcelas, encargos, créditos e pagamentos. */
  async get(
    workspaceId: string,
    id: string,
    manager = this.dataSource.manager,
  ): Promise<InvoiceDetail> {
    const summary = await this.summary(manager, workspaceId, id);
    const [cardRow]: ({ card: InvoiceDetail['card'] } | undefined)[] = await manager.query(
      `SELECT ${cardRefJson('cc')} AS card FROM credit_cards cc WHERE cc.id = $1`,
      [summary.cardId],
    );
    const items: {
      id: string;
      kind: InvoiceItemDto['kind'];
      description: string;
      amount_cents: string;
      category: CategoryRef;
      person: PersonRef | null;
      purchase_id: string | null;
      purchase_date: string | null;
      installment_number: number | null;
      installments_count: number | null;
      anticipated: boolean;
    }[] = await manager.query(
      `SELECT it.id, it.kind, it.description, it.amount_cents, ${categoryRefJson('c', 'pc')} AS category,
              ${personRefJson('pe')} AS person, it.purchase_id, p.purchase_date, it.installment_number, p.installments_count,
              it.anticipated_at IS NOT NULL AS anticipated
         FROM invoice_items it
         JOIN categories c ON c.id = it.category_id
         LEFT JOIN categories pc ON pc.id = c.parent_id
         LEFT JOIN purchases p ON p.id = it.purchase_id
         LEFT JOIN people pe ON pe.id = p.person_id
        WHERE it.invoice_id = $1
        ORDER BY CASE it.kind WHEN 'installment' THEN 0 WHEN 'charge' THEN 1 ELSE 2 END,
                 p.purchase_date, it.created_at`,
      [id],
    );
    const payments: {
      id: string;
      account: AccountRef;
      amount_cents: string;
      paid_on: string;
      reversed: boolean;
      created_at: Date;
    }[] = await manager.query(
      `SELECT ip.id, ${accountRefJson('a')} AS account, ip.amount_cents, ip.paid_on,
              ip.reversed_at IS NOT NULL AS reversed, ip.created_at
         FROM invoice_payments ip JOIN accounts a ON a.id = ip.account_id
        WHERE ip.invoice_id = $1
        ORDER BY ip.paid_on, ip.created_at`,
      [id],
    );
    return {
      ...summary,
      card: cardRow?.card ?? {
        id: summary.cardId,
        name: '',
        color: 'slate',
        icon: 'credit-card',
        archived: false,
      },
      items: items.map((item) => ({
        id: item.id,
        kind: item.kind,
        description: item.description,
        amountCents: toCents(item.amount_cents),
        category: item.category,
        person: item.person,
        purchaseId: item.purchase_id,
        purchaseDate: item.purchase_date,
        installmentNumber: item.installment_number,
        installmentsCount: item.installments_count,
        anticipated: item.anticipated,
      })),
      payments: payments.map((payment): InvoicePaymentDto => ({
        id: payment.id,
        account: payment.account,
        amountCents: toCents(payment.amount_cents),
        paidOn: payment.paid_on,
        reversed: payment.reversed,
        createdAt: payment.created_at.toISOString(),
      })),
    };
  }

  /**
   * RF078/RF079 (UC005): pagamento integral, parcial ou antecipado. Sai da conta (ledger) e
   * reduz a obrigação; não é despesa (RN004, RN005). Acima do restante é bloqueado (Q-8).
   */
  async pay(ctx: AuthContext, id: string, data: InvoicePaymentCreateData): Promise<InvoiceDetail> {
    return this.dataSource.transaction(async (manager) => {
      const invoice = await this.lockInvoice(manager, ctx.workspaceId, id);
      const account = await this.accounts.load(manager, ctx.workspaceId, data.accountId);
      assertActive(account, 'accountId');
      assertEffectiveDate(data.paidOn, account, 'paidOn');
      const segments = await this.book.segments(manager, invoice.cardId);
      if (invoice.closingDate > this.book.currentDates(segments).closingDate) {
        throw FinanceErrors.invalidState(
          'Esta fatura ainda não abriu. Pague a fatura atual ou uma já fechada.',
        );
      }
      const summary = await this.summary(manager, ctx.workspaceId, id);
      if (summary.remainingCents === 0) throw FinanceErrors.nothingToPay();
      if (data.amountCents > summary.remainingCents) {
        throw FinanceErrors.amountExceedsRemaining(summary.remainingCents);
      }
      const payment = await manager.save(
        manager.create(InvoicePayment, {
          workspaceId: ctx.workspaceId,
          invoiceId: id,
          accountId: account.id,
          amountCents: data.amountCents,
          paidOn: data.paidOn,
          reversedAt: null,
        }),
      );
      await this.ledger.post(manager, {
        workspaceId: ctx.workspaceId,
        accountId: account.id,
        amountCents: -data.amountCents,
        entryDate: data.paidOn,
        kind: 'invoice_payment',
        invoicePaymentId: payment.id,
      });
      await this.historyLog.record(manager, ctx, 'invoice', id, 'invoice_paid', {
        amountCents: data.amountCents,
        paidOn: data.paidOn,
        accountId: account.id,
      });
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  /** RF081: estorno do pagamento restaura o saldo da conta e a obrigação, com histórico. */
  async reversePayment(ctx: AuthContext, id: string, paymentId: string): Promise<InvoiceDetail> {
    return this.dataSource.transaction(async (manager) => {
      await this.lockInvoice(manager, ctx.workspaceId, id);
      const payment = await manager.findOne(InvoicePayment, {
        where: { id: paymentId, invoiceId: id, workspaceId: ctx.workspaceId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!payment) throw FinanceErrors.notFoundMasculine('Pagamento');
      if (payment.reversedAt) throw FinanceErrors.invalidState('Este pagamento já foi estornado.');
      await this.ledger.reverseBySource(manager, ctx.workspaceId, { invoicePaymentId: paymentId });
      payment.reversedAt = new Date();
      await manager.save(payment);
      await this.historyLog.record(manager, ctx, 'invoice', id, 'invoice_payment_reversed', {
        amountCents: payment.amountCents,
        paidOn: payment.paidOn,
      });
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  /** RF080 / RN024: juros, multa, IOF e anuidade são lançados manualmente. */
  async addCharge(
    ctx: AuthContext,
    id: string,
    data: InvoiceChargeCreateData,
  ): Promise<InvoiceDetail> {
    return this.dataSource.transaction(async (manager) => {
      const invoice = await this.lockInvoice(manager, ctx.workspaceId, id);
      await this.categories.assertUsable(manager, ctx.workspaceId, data.categoryId, 'expense');
      await manager.save(
        manager.create(InvoiceItem, {
          workspaceId: ctx.workspaceId,
          cardId: invoice.cardId,
          invoiceId: id,
          kind: 'charge',
          purchaseId: null,
          installmentNumber: null,
          amountCents: data.amountCents,
          categoryId: data.categoryId,
          description: data.description,
          anticipatedAt: null,
        }),
      );
      await this.historyLog.record(manager, ctx, 'invoice', id, 'charge_added', {
        description: data.description,
        amountCents: data.amountCents,
      });
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  /**
   * Q-36: diferença entre o valor calculado e o cobrado pelo banco. Fica na categoria "Outros"
   * e vale em qualquer fatura, sem deixá-la negativa nem abaixo do que já foi pago.
   */
  async addAdjustment(
    ctx: AuthContext,
    id: string,
    data: InvoiceAdjustmentCreateData,
  ): Promise<InvoiceDetail> {
    return this.dataSource.transaction(async (manager) => {
      const invoice = await this.lockInvoice(manager, ctx.workspaceId, id);
      const { remainingCents } = await this.summary(manager, ctx.workspaceId, id);
      if (data.amountCents < -remainingCents) throw FinanceErrors.adjustmentExceeds(remainingCents);
      const category = await manager.findOneByOrFail(Category, {
        workspaceId: ctx.workspaceId,
        type: 'expense',
        isSystem: true,
      });
      const description = data.description ?? 'Ajuste de valor';
      await manager.save(
        manager.create(InvoiceItem, {
          workspaceId: ctx.workspaceId,
          cardId: invoice.cardId,
          invoiceId: id,
          kind: 'adjustment',
          purchaseId: null,
          installmentNumber: null,
          amountCents: data.amountCents,
          categoryId: category.id,
          description,
          anticipatedAt: null,
        }),
      );
      await this.historyLog.record(manager, ctx, 'invoice', id, 'invoice_adjusted', {
        description,
        amountCents: data.amountCents,
      });
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  removeCharge(ctx: AuthContext, id: string, itemId: string): Promise<InvoiceDetail> {
    return this.removeItem(ctx, id, itemId, 'charge');
  }

  removeAdjustment(ctx: AuthContext, id: string, itemId: string): Promise<InvoiceDetail> {
    return this.removeItem(ctx, id, itemId, 'adjustment');
  }

  private removeItem(
    ctx: AuthContext,
    id: string,
    itemId: string,
    kind: 'charge' | 'adjustment',
  ): Promise<InvoiceDetail> {
    return this.dataSource.transaction(async (manager) => {
      await this.lockInvoice(manager, ctx.workspaceId, id);
      const item = await manager.findOne(InvoiceItem, {
        where: { id: itemId, invoiceId: id, workspaceId: ctx.workspaceId, kind },
      });
      if (!item) {
        throw FinanceErrors.notFoundMasculine(kind === 'charge' ? 'Encargo' : 'Ajuste');
      }
      const summary = await this.summary(manager, ctx.workspaceId, id);
      if (item.amountCents > 0 && summary.paidCents > summary.totalCents - item.amountCents) {
        throw FinanceErrors.chargeAlreadyPaid();
      }
      await manager.delete(InvoiceItem, { id: itemId });
      const action = kind === 'charge' ? 'charge_removed' : 'invoice_adjustment_removed';
      await this.historyLog.record(manager, ctx, 'invoice', id, action, {
        description: item.description,
        amountCents: item.amountCents,
      });
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  history(ctx: AuthContext, id: string): Promise<HistoryEvent[]> {
    return this.dataSource.transaction(async (manager) => {
      await this.load(manager, ctx.workspaceId, id);
      return this.historyLog.list(manager, ctx.workspaceId, 'invoice', id);
    });
  }

  private async summary(
    manager: EntityManager,
    workspaceId: string,
    id: string,
  ): Promise<InvoiceSummary> {
    const invoice = await this.load(manager, workspaceId, id);
    const [persisted = []] = (
      await this.book.summaries(manager, workspaceId, [invoice.cardId])
    ).values();
    const summary = persisted.find((item) => item.id === id);
    if (!summary) throw FinanceErrors.notFound('Fatura');
    return summary;
  }

  private async load(manager: EntityManager, workspaceId: string, id: string): Promise<Invoice> {
    const invoice = await manager.findOne(Invoice, { where: { id, workspaceId } });
    if (!invoice) throw FinanceErrors.notFound('Fatura');
    return invoice;
  }

  /** Trava o cartão da fatura (serializa pagamentos e encargos — RN011). */
  private async lockInvoice(
    manager: EntityManager,
    workspaceId: string,
    id: string,
  ): Promise<Invoice> {
    const { cardId } = await this.load(manager, workspaceId, id);
    await this.book.lockCard(manager, workspaceId, cardId);
    return this.load(manager, workspaceId, id);
  }
}
