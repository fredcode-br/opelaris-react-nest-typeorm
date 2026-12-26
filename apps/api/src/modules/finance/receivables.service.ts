import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { Category, CreditCard, Transaction } from './entities.js';
import { FinanceErrors } from './finance-errors.js';
import { HistoryService } from './history.service.js';
import { InvoiceBook } from './invoice-book.service.js';
import { toCents } from './money.js';

type Actor = Pick<AuthContext, 'workspaceId' | 'userId'>;

/** O que uma pessoa gastou numa fatura (só parcelas; créditos vêm à parte). */
interface Share {
  invoiceId: string;
  closingDate: string;
  personId: string;
  personName: string;
  grossCents: number;
}

const MAX_DESCRIPTION = 120;

/**
 * Compras no cartão com responsável (Q-32): em cada fatura, tudo o que é da mesma pessoa vira uma
 * única receita a receber ("Thamires Cartão X"), fora do cartão, na data de fechamento. A fatura
 * continua inteira do titular.
 *
 * As receitas são sempre recalculadas a partir das compras (`sync`), nunca ajustadas à parte:
 * - o que já foi recebido é preservado; se entrar compra nova, a diferença volta a ficar pendente;
 * - estornos e descontos das compras da pessoa abatem o que ela ainda deve, da mais antiga em diante;
 * - receita cancelada pelo usuário é dívida perdoada: só o que entrar depois é cobrado;
 * - conta, categoria e observações podem ser trocadas na própria receita e são mantidas.
 *
 * Uma por pessoa e fatura é garantido pela trava do cartão, exigida em `sync`.
 */
@Injectable()
export class ReceivablesService {
  constructor(
    private readonly book: InvoiceBook,
    private readonly historyLog: HistoryService,
  ) {}

  /** Atribuir a alguém exige uma conta para receber. */
  async assertAccount(manager: EntityManager, workspaceId: string): Promise<void> {
    if (!(await this.accountFor(manager, workspaceId, null))) {
      throw FinanceErrors.receivableNeedsAccount();
    }
  }

  /** Trava o cartão de origem antes da receita: mesma ordem das escritas de crédito. */
  async lockOrigin(manager: EntityManager, workspaceId: string, id: string): Promise<void> {
    const [row]: { card_id: string | null }[] = await manager.query(
      'SELECT card_id FROM transactions WHERE id = $1 AND workspace_id = $2',
      [id, workspaceId],
    );
    if (row?.card_id) await this.book.lockCard(manager, workspaceId, row.card_id);
  }

  /** Cartões com compras ou receitas da pessoa, já travados em ordem de id. */
  async lockCardsOf(
    manager: EntityManager,
    workspaceId: string,
    personId: string,
  ): Promise<string[]> {
    const rows: { card_id: string }[] = await manager.query(
      `SELECT card_id FROM purchases WHERE workspace_id = $1 AND person_id = $2
        UNION
       SELECT card_id FROM transactions
        WHERE workspace_id = $1 AND person_id = $2 AND card_id IS NOT NULL
        ORDER BY card_id`,
      [workspaceId, personId],
    );
    for (const row of rows) await this.book.lockCard(manager, workspaceId, row.card_id);
    return rows.map((row) => row.card_id);
  }

  /** Deixa as receitas iguais ao que as compras dizem. Repetir não muda nada. */
  async sync(manager: EntityManager, actor: Actor, cardId: string): Promise<void> {
    const { workspaceId } = actor;
    const existing = await manager.find(Transaction, {
      where: { cardId, workspaceId },
      order: { createdAt: 'ASC', id: 'ASC' },
      lock: { mode: 'pessimistic_write' },
    });
    const shares = await this.shares(manager, workspaceId, cardId);
    if (shares.length === 0 && existing.length === 0) return;

    const card = await manager.findOneByOrFail(CreditCard, { id: cardId, workspaceId });
    const settledById = await this.settledCents(manager, existing);
    const settledOf = (row: Transaction) => settledById.get(row.id) ?? 0;
    const credits = await this.creditsByPerson(manager, workspaceId, cardId);
    const pending = new Set(existing);

    for (const share of shares) {
      const own = existing.filter(
        (row) => row.invoiceId === share.invoiceId && row.personId === share.personId,
      );
      own.forEach((row) => pending.delete(row));
      // Duas faturas que viraram uma: a primeira receita segue, as outras ficam com o já recebido.
      const [main, ...extra] = own.filter((row) => row.status !== 'canceled');
      const waived = own
        .filter((row) => row.status === 'canceled')
        .reduce((sum, row) => sum + row.amountCents, 0);
      let owed = Math.max(0, share.grossCents - waived);
      for (const row of extra) {
        owed = Math.max(0, owed - settledOf(row));
        await this.keepSettled(manager, actor, row, settledOf(row));
      }
      const settled = main ? settledOf(main) : 0;
      const available = credits.get(share.personId) ?? 0;
      const credit = Math.min(available, Math.max(0, owed - settled));
      credits.set(share.personId, available - credit);
      const amountCents = Math.max(owed - credit, settled);
      if (amountCents === 0) {
        if (main) await this.drop(manager, actor, main);
        continue;
      }
      const fields = {
        description: `${share.personName} ${card.name}`.slice(0, MAX_DESCRIPTION),
        amountCents,
        date: share.closingDate,
        dueDate: share.closingDate,
      };
      if (main) await this.change(manager, actor, main, fields, settled);
      else await this.create(manager, actor, card, share, fields);
    }

    // A pessoa não tem mais nada nessa fatura (ou foi excluída): sobra só o que ela já pagou.
    for (const row of pending) {
      if (row.personId === null) {
        // Pessoa excluída: o nome dela sai também da descrição.
        const description = `Compras de terceiros ${card.name}`.slice(0, MAX_DESCRIPTION);
        await this.change(manager, actor, row, { description }, settledOf(row));
      }
      await this.keepSettled(manager, actor, row, settledOf(row));
    }
  }

  private async keepSettled(
    manager: EntityManager,
    actor: Actor,
    row: Transaction,
    settledCents: number,
  ): Promise<void> {
    if (row.status === 'canceled') return;
    if (settledCents === 0) await this.drop(manager, actor, row);
    else await this.change(manager, actor, row, { amountCents: settledCents }, settledCents);
  }

  private async create(
    manager: EntityManager,
    actor: Actor,
    card: CreditCard,
    share: Share,
    fields: Pick<Transaction, 'description' | 'amountCents' | 'date' | 'dueDate'>,
  ): Promise<void> {
    const accountId = await this.accountFor(manager, actor.workspaceId, card.defaultAccountId);
    // Só acontece se a última conta foi excluída depois; a receita nasce na próxima sincronização.
    if (!accountId) return;
    const category = await manager.findOneByOrFail(Category, {
      workspaceId: actor.workspaceId,
      type: 'income',
      isSystem: true,
    });
    const row = await manager.save(
      manager.create(Transaction, {
        ...fields,
        workspaceId: actor.workspaceId,
        type: 'income',
        categoryId: category.id,
        accountId,
        status: 'pending',
        notes: null,
        personId: share.personId,
        transferId: null,
        cardId: card.id,
        invoiceId: share.invoiceId,
      }),
    );
    await this.historyLog.record(manager, actor, 'transaction', row.id, 'receivable_created');
  }

  private async change(
    manager: EntityManager,
    actor: Actor,
    row: Transaction,
    fields: Partial<Transaction>,
    settledCents: number,
  ): Promise<void> {
    const changes: Record<string, unknown> = this.historyLog.diff(row, fields);
    if (Object.keys(changes).length === 0) return;
    // A descrição traz o nome da pessoa, que não fica na auditoria (LGPD).
    if (changes.description) changes.description = {};
    Object.assign(row, fields);
    if (row.status !== 'canceled') {
      row.status = settledCents > 0 && settledCents === row.amountCents ? 'received' : 'pending';
    }
    await manager.save(row);
    await this.historyLog.record(manager, actor, 'transaction', row.id, 'updated', changes);
  }

  /** Nada mais a receber: some, ou fica cancelada no histórico se já teve recebimento estornado. */
  private async drop(manager: EntityManager, actor: Actor, row: Transaction): Promise<void> {
    const [used]: { has: boolean }[] = await manager.query(
      'SELECT EXISTS (SELECT 1 FROM settlements WHERE transaction_id = $1) AS has',
      [row.id],
    );
    if (used?.has) {
      row.status = 'canceled';
      // Solta da fatura: não é dívida perdoada, então não abate compras futuras dela.
      row.invoiceId = null;
      await manager.save(row);
      await this.historyLog.record(manager, actor, 'transaction', row.id, 'canceled');
      return;
    }
    await manager.delete(Transaction, { id: row.id, workspaceId: row.workspaceId });
    await this.historyLog.record(manager, actor, 'transaction', row.id, 'deleted', {
      amountCents: row.amountCents,
    });
  }

  /** Conta de pagamento do cartão; senão, a ativa mais antiga; arquivada só se não houver outra. */
  private async accountFor(
    manager: EntityManager,
    workspaceId: string,
    preferredId: string | null,
  ): Promise<string | null> {
    const [row]: { id: string }[] = await manager.query(
      `SELECT id FROM accounts WHERE workspace_id = $1
        ORDER BY archived_at IS NOT NULL, (id = $2::uuid) IS NOT TRUE, created_at, id LIMIT 1`,
      [workspaceId, preferredId],
    );
    return row?.id ?? null;
  }

  private async shares(
    manager: EntityManager,
    workspaceId: string,
    cardId: string,
  ): Promise<Share[]> {
    const rows: {
      invoice_id: string;
      closing_date: string;
      person_id: string;
      person_name: string;
      gross: string;
    }[] = await manager.query(
      `SELECT i.id AS invoice_id, i.closing_date, pe.id AS person_id, pe.name AS person_name,
              SUM(it.amount_cents) AS gross
         FROM invoice_items it
         JOIN invoices i ON i.id = it.invoice_id
         JOIN purchases p ON p.id = it.purchase_id
         JOIN people pe ON pe.id = p.person_id
        WHERE it.card_id = $1 AND it.workspace_id = $2 AND it.kind = 'installment'
        GROUP BY i.id, i.closing_date, pe.id, pe.name
        ORDER BY i.closing_date, pe.id`,
      [cardId, workspaceId],
    );
    return rows.map((row) => ({
      invoiceId: row.invoice_id,
      closingDate: row.closing_date,
      personId: row.person_id,
      personName: row.person_name,
      grossCents: toCents(row.gross),
    }));
  }

  /**
   * Estornos e descontos das compras de cada pessoa, em qualquer fatura do cartão. Limitados às
   * parcelas da própria compra: o crédito de uma compra cancelada não abate as outras.
   */
  private async creditsByPerson(
    manager: EntityManager,
    workspaceId: string,
    cardId: string,
  ): Promise<Map<string, number>> {
    const rows: { person_id: string; total: string }[] = await manager.query(
      `SELECT person_id, SUM(LEAST(credited, billed)) AS total
         FROM (SELECT p.person_id,
                      COALESCE(-SUM(it.amount_cents) FILTER (WHERE it.kind = 'credit'), 0) AS credited,
                      COALESCE(SUM(it.amount_cents) FILTER (WHERE it.kind = 'installment'), 0) AS billed
                 FROM invoice_items it JOIN purchases p ON p.id = it.purchase_id
                WHERE it.card_id = $1 AND it.workspace_id = $2 AND it.invoice_id IS NOT NULL
                  AND p.person_id IS NOT NULL
                GROUP BY p.id, p.person_id) by_purchase
        GROUP BY person_id`,
      [cardId, workspaceId],
    );
    return new Map(rows.map((row) => [row.person_id, toCents(row.total)]));
  }

  private async settledCents(
    manager: EntityManager,
    rows: readonly Transaction[],
  ): Promise<Map<string, number>> {
    if (rows.length === 0) return new Map();
    const totals: { id: string; total: string }[] = await manager.query(
      `SELECT transaction_id AS id, SUM(amount_cents) AS total FROM settlements
        WHERE transaction_id = ANY($1) AND reversed_at IS NULL GROUP BY transaction_id`,
      [rows.map((row) => row.id)],
    );
    return new Map(totals.map((row) => [row.id, toCents(row.total)]));
  }
}
