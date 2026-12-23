import { Injectable } from '@nestjs/common';
import {
  installmentInvoices,
  invoiceForDate,
  nextInvoice,
  type CycleSegment,
  type InvoiceDates,
  type InvoiceStatus,
  type InvoiceSummary,
} from '@opelaris/shared';
import type { EntityManager } from 'typeorm';
import { CardCycle, CreditCard, Invoice, InvoiceItem } from './entities.js';
import { today } from './finance-dates.js';
import { FinanceErrors } from './finance-errors.js';
import { toCents } from './money.js';

interface InvoiceRow {
  id: string;
  card_id: string;
  closing_date: string;
  due_date: string;
  items: string;
  paid: string;
}

/** Limite de segurança ao percorrer ciclos (100 anos de faturas mensais). */
const MAX_CYCLES = 1200;

/**
 * Livro de faturas: tudo o que é derivado (total, pago, restante, status, limite usado) e o
 * posicionamento de parcelas nos ciclos. Nada disso é gravado (plano §9.3).
 */
@Injectable()
export class InvoiceBook {
  /** Trava o cartão: todas as escritas de crédito de um cartão são serializadas (RN011). */
  async lockCard(manager: EntityManager, workspaceId: string, id: string): Promise<CreditCard> {
    const card = await manager.findOne(CreditCard, {
      where: { id, workspaceId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!card) throw FinanceErrors.notFoundMasculine('Cartão');
    return card;
  }

  async segments(manager: EntityManager, cardId: string): Promise<CycleSegment[]> {
    const rows = await manager.find(CardCycle, { where: { cardId } });
    return rows.map((row) => ({
      closingDay: row.closingDay,
      dueDay: row.dueDay,
      appliesAfter: row.appliesAfter,
    }));
  }

  async segmentsByCard(
    manager: EntityManager,
    cardIds: string[],
  ): Promise<Map<string, CycleSegment[]>> {
    const result = new Map<string, CycleSegment[]>();
    if (cardIds.length === 0) return result;
    const rows: {
      card_id: string;
      closing_day: number;
      due_day: number;
      applies_after: string | null;
    }[] = await manager.query(
      'SELECT card_id, closing_day, due_day, applies_after FROM card_cycles WHERE card_id = ANY($1)',
      [cardIds],
    );
    for (const row of rows) {
      const list = result.get(row.card_id) ?? [];
      list.push({
        closingDay: row.closing_day,
        dueDay: row.due_day,
        appliesAfter: row.applies_after,
      });
      result.set(row.card_id, list);
    }
    return result;
  }

  /**
   * Faturas gravadas dos cartões, em ordem, com crédito transportado e status.
   * Saldo credor (total < 0) passa para a fatura seguinte; saldo devedor não (RN024).
   */
  async summaries(
    manager: EntityManager,
    workspaceId: string,
    cardIds: string[],
  ): Promise<Map<string, InvoiceSummary[]>> {
    const result = new Map<string, InvoiceSummary[]>();
    if (cardIds.length === 0) return result;
    const rows: InvoiceRow[] = await manager.query(
      `SELECT i.id, i.card_id, i.closing_date, i.due_date,
              COALESCE((SELECT SUM(it.amount_cents) FROM invoice_items it WHERE it.invoice_id = i.id), 0) AS items,
              COALESCE((SELECT SUM(p.amount_cents) FROM invoice_payments p
                         WHERE p.invoice_id = i.id AND p.reversed_at IS NULL), 0) AS paid
         FROM invoices i
        WHERE i.workspace_id = $1 AND i.card_id = ANY($2)
        ORDER BY i.card_id, i.closing_date`,
      [workspaceId, cardIds],
    );
    const now = today();
    let carry = 0;
    let previousCard = '';
    for (const row of rows) {
      if (row.card_id !== previousCard) {
        carry = 0;
        previousCard = row.card_id;
      }
      const summary = summarize(
        {
          id: row.id,
          cardId: row.card_id,
          closingDate: row.closing_date,
          dueDate: row.due_date,
        },
        toCents(row.items),
        carry,
        toCents(row.paid),
        now,
      );
      carry = Math.min(0, summary.totalCents - summary.paidCents);
      const list = result.get(row.card_id) ?? [];
      list.push(summary);
      result.set(row.card_id, list);
    }
    return result;
  }

  /** Resumo de uma fatura, gravada ou não (fatura vazia ainda não gravada → id null). */
  summaryFor(
    cardId: string,
    dates: InvoiceDates,
    persisted: readonly InvoiceSummary[],
  ): InvoiceSummary {
    const found = persisted.find((item) => item.closingDate === dates.closingDate);
    if (found) return found;
    const previous = persisted.filter((item) => item.closingDate < dates.closingDate).at(-1);
    const carry = previous ? Math.min(0, previous.totalCents - previous.paidCents) : 0;
    return summarize({ id: null, cardId, ...dates }, 0, carry, 0, today());
  }

  /** Fatura aberta agora: recebe as compras de hoje. */
  currentDates(segments: readonly CycleSegment[]): InvoiceDates {
    return invoiceForDate(segments, today());
  }

  /** RF066: obrigações não liquidadas (parcelas e encargos lançados − créditos − pagamentos). */
  usedCents(persisted: readonly InvoiceSummary[]): number {
    const used = persisted.reduce((sum, item) => sum + item.itemsCents - item.paidCents, 0);
    return Math.max(0, used);
  }

  /** UC004: acima do limite disponível só com confirmação explícita. */
  async assertLimit(
    manager: EntityManager,
    card: CreditCard,
    neededCents: number,
    confirmed: boolean,
  ): Promise<void> {
    if (confirmed || neededCents === 0) return;
    const [persisted = []] = (await this.summaries(manager, card.workspaceId, [card.id])).values();
    const available = card.limitCents - this.usedCents(persisted);
    if (neededCents > available) throw FinanceErrors.limitExceeded(available, neededCents);
  }

  /**
   * Faturas com compras ainda não lançadas somadas (previsão, RF102). O crédito é transportado
   * de novo, então uma sobra anterior também abate o que ainda vai entrar.
   */
  project(
    persisted: readonly InvoiceSummary[],
    expected: readonly (InvoiceDates & { amountCents: number })[],
  ): { dueDate: string; remainingCents: number }[] {
    const invoices = new Map(
      persisted.map((item) => [
        item.closingDate,
        { dueDate: item.dueDate, items: item.itemsCents, paid: item.paidCents },
      ]),
    );
    for (const { closingDate, dueDate, amountCents } of expected) {
      const invoice = invoices.get(closingDate) ?? { dueDate, items: 0, paid: 0 };
      invoice.items += amountCents;
      invoices.set(closingDate, invoice);
    }
    let carry = 0;
    return [...invoices.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, { dueDate, items, paid }]) => {
        const left = items + carry - paid;
        carry = Math.min(0, left);
        return { dueDate, remainingCents: Math.max(0, left) };
      });
  }

  /** Grava a fatura do ciclo quando o primeiro item cai nela (sem job de fechamento). */
  async ensureInvoice(
    manager: EntityManager,
    card: CreditCard,
    dates: InvoiceDates,
  ): Promise<Invoice> {
    const existing = await manager.findOne(Invoice, {
      where: { cardId: card.id, closingDate: dates.closingDate },
    });
    if (existing) return existing;
    return manager.save(
      manager.create(Invoice, {
        workspaceId: card.workspaceId,
        cardId: card.id,
        closingDate: dates.closingDate,
        dueDate: dates.dueDate,
      }),
    );
  }

  /** Faturas de cada parcela a partir da data da compra (CT012). */
  scheduleFor(segments: readonly CycleSegment[], date: string, count: number): InvoiceDates[] {
    return installmentInvoices(segments, date, count);
  }

  /**
   * Cria as parcelas de uma compra: as primeiras `paidOutside` ficam fora de faturas
   * (Q-18); as demais, uma por ciclo a partir da fatura da data da compra.
   */
  async placeInstallments(
    manager: EntityManager,
    card: CreditCard,
    segments: readonly CycleSegment[],
    purchase: { id: string; date: string; description: string; categoryId: string },
    amounts: readonly number[],
    paidOutside: number,
  ): Promise<void> {
    const schedule = this.scheduleFor(segments, purchase.date, amounts.length);
    for (const [index, amountCents] of amounts.entries()) {
      const number = index + 1;
      const dates = schedule[index];
      const invoice =
        number <= paidOutside || !dates ? null : await this.ensureInvoice(manager, card, dates);
      await manager.save(
        manager.create(InvoiceItem, {
          workspaceId: card.workspaceId,
          cardId: card.id,
          invoiceId: invoice?.id ?? null,
          kind: 'installment',
          purchaseId: purchase.id,
          installmentNumber: number,
          amountCents,
          categoryId: purchase.categoryId,
          description: purchase.description,
          anticipatedAt: null,
        }),
      );
    }
  }

  /**
   * Fatura que recebe créditos (estornos, L-4): a primeira ainda não fechada e sem
   * pagamentos, para o crédito abater um valor que ainda vai ser pago.
   */
  async creditTarget(
    manager: EntityManager,
    card: CreditCard,
    segments: readonly CycleSegment[],
  ): Promise<Invoice> {
    const [persisted = []] = (await this.summaries(manager, card.workspaceId, [card.id])).values();
    let dates = this.currentDates(segments);
    for (let guard = 0; guard < MAX_CYCLES; guard += 1) {
      const found = persisted.find((item) => item.closingDate === dates.closingDate);
      if (!found || found.paidCents === 0) return this.ensureInvoice(manager, card, dates);
      dates = nextInvoice(segments, dates.closingDate);
    }
    /* c8 ignore next */
    throw new Error('Nenhuma fatura disponível para o crédito.');
  }

  /** Remove faturas sem itens nem pagamentos (sobras de edição, cancelamento ou ciclo). */
  async pruneEmpty(manager: EntityManager, cardId: string): Promise<void> {
    await manager.query(
      `DELETE FROM invoices i
        WHERE i.card_id = $1
          AND NOT EXISTS (SELECT 1 FROM invoice_items it WHERE it.invoice_id = i.id)
          AND NOT EXISTS (SELECT 1 FROM invoice_payments p WHERE p.invoice_id = i.id)`,
      [cardId],
    );
  }
}

function summarize(
  base: Pick<InvoiceSummary, 'id' | 'cardId' | 'closingDate' | 'dueDate'>,
  itemsCents: number,
  carriedCreditCents: number,
  paidCents: number,
  now: string,
): InvoiceSummary {
  const totalCents = itemsCents + carriedCreditCents;
  const remainingCents = Math.max(0, totalCents - paidCents);
  const closed = base.closingDate <= now;
  let status: InvoiceStatus;
  if (paidCents > 0 && remainingCents === 0) status = 'paid';
  else if (paidCents > 0) status = 'partial';
  else if (!closed) status = 'open';
  else if (totalCents <= 0) status = 'paid';
  else status = 'closed';
  return {
    ...base,
    itemsCents,
    carriedCreditCents,
    totalCents,
    paidCents,
    remainingCents,
    status,
    overdue: closed && remainingCents > 0 && base.dueDate < now,
    locked: closed || paidCents > 0,
  };
}
