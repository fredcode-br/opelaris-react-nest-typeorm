import { Injectable } from '@nestjs/common';
import {
  addDays,
  type CategoryFact,
  type DashboardFactsQuery,
  type DashboardQuery,
  type DashboardSummary,
  type Evolution,
  type EvolutionQuery,
  type Forecast,
  type ForecastPoint,
  type ForecastQuery,
  invoiceForDate,
  type InvoiceSummary,
  monthBounds,
  type ObligationTotals,
  parseYearMonth,
  type RecentMovement,
  shiftYearMonth,
  type Upcoming,
  type UpcomingItem,
  type UpcomingQuery,
  yearMonthKey,
} from '@opelaris/shared';
import { DataSource, type EntityManager } from 'typeorm';
import { Account, Category, CreditCard } from './entities.js';
import { today } from './finance-dates.js';
import { FinanceErrors } from './finance-errors.js';
import { AnalyticsService } from './analytics.service.js';
import { InvoiceBook } from './invoice-book.service.js';
import { toCents } from './money.js';
import { RecurrencesService } from './recurrences.service.js';
import { accountRefJson, categoryRefJson, EFFECTIVE_ENTRY, SqlParams } from './sql.js';

interface FactFilters {
  accountId?: string;
  cardId?: string;
  categoryId?: string;
  status?: 'all' | 'realized' | 'forecast';
}

interface CardRow {
  id: string;
  name: string;
  default_account_id: string | null;
}

interface OpenInvoice {
  summary: InvoiceSummary;
  card: CardRow;
}

const latest = (a: string, b: string) => (a > b ? a : b);

/**
 * Dashboard (LR006): indicadores do mês, evolução, previsão de saldo e vencimentos.
 * Tudo é calculado na hora a partir do ledger, da visão `finance_facts` e das faturas —
 * nada é guardado (RF059: realizado e previsto sempre separados).
 */
@Injectable()
export class DashboardService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly book: InvoiceBook,
    private readonly analytics: AnalyticsService,
    private readonly recurrences: RecurrencesService,
  ) {}

  /** RF060: lançamentos que compõem um indicador, com os mesmos filtros. */
  async facts(workspaceId: string, query: DashboardFactsQuery): Promise<CategoryFact[]> {
    await this.assertFilters(this.dataSource.manager, workspaceId, query);
    return this.analytics.facts(workspaceId, query);
  }

  async summary(workspaceId: string, query: DashboardQuery): Promise<DashboardSummary> {
    const manager = this.dataSource.manager;
    await this.assertFilters(manager, workspaceId, query);
    const now = today();
    const current = monthBounds(query.month);
    const compare = query.compareMonth ? monthBounds(query.compareMonth) : null;

    // Receitas e despesas do mês (e do mês comparado), pela visão de fatos.
    const params = new SqlParams();
    const ws = params.add(workspaceId);
    const from = params.add(current.from);
    const to = params.add(current.to);
    const cFrom = params.add(compare?.from ?? '0001-01-01');
    const cTo = params.add(compare?.to ?? '0001-01-01');
    const filters = this.factFilters(params, query);
    const [flows]: Record<string, string>[] = await manager.query(
      `SELECT
         COALESCE(SUM(f.amount_cents) FILTER (WHERE f.type = 'income' AND f.status = 'realized' AND f.fact_date BETWEEN ${from} AND ${to}), 0) AS income_realized,
         COALESCE(SUM(f.amount_cents) FILTER (WHERE f.type = 'income' AND f.status = 'forecast' AND f.fact_date BETWEEN ${from} AND ${to}), 0) AS income_forecast,
         COALESCE(SUM(f.amount_cents) FILTER (WHERE f.type = 'income' AND f.status = 'realized' AND f.fact_date BETWEEN ${cFrom} AND ${cTo}), 0) AS income_compare,
         COALESCE(SUM(f.amount_cents) FILTER (WHERE f.type = 'expense' AND f.status = 'realized' AND f.fact_date BETWEEN ${from} AND ${to}), 0) AS expense_realized,
         COALESCE(SUM(f.amount_cents) FILTER (WHERE f.type = 'expense' AND f.status = 'forecast' AND f.fact_date BETWEEN ${from} AND ${to}), 0) AS expense_forecast,
         COALESCE(SUM(f.amount_cents) FILTER (WHERE f.type = 'expense' AND f.status = 'realized' AND f.fact_date BETWEEN ${cFrom} AND ${cTo}), 0) AS expense_compare
         FROM finance_facts f
         JOIN categories c ON c.id = f.category_id
        WHERE f.workspace_id = ${ws} ${filters.map((filter) => `AND ${filter}`).join(' ')}`,
      params.values,
    );
    const value = (key: string) => toCents(flows?.[key] ?? 0);
    const income = {
      realizedCents: value('income_realized'),
      forecastCents: value('income_forecast'),
      compareRealizedCents: compare ? value('income_compare') : null,
    };
    const expense = {
      realizedCents: value('expense_realized'),
      forecastCents: value('expense_forecast'),
      compareRealizedCents: compare ? value('expense_compare') : null,
    };

    // A pagar / a receber: pendentes que vencem no mês ou já estão atrasados.
    const pending = await this.pendingObligations(manager, workspaceId, query, current, now);
    const invoices = query.categoryId
      ? []
      : (await this.openInvoices(manager, workspaceId, query)).filter(
          ({ summary }) =>
            summary.dueDate <= current.to && (summary.dueDate >= current.from || summary.overdue),
        );

    return {
      month: query.month,
      compareMonth: query.compareMonth ?? null,
      balanceCents: await this.balance(manager, workspaceId, query.accountId, now),
      income,
      expense,
      result: {
        realizedCents: income.realizedCents - expense.realizedCents,
        projectedCents:
          income.realizedCents +
          income.forecastCents -
          expense.realizedCents -
          expense.forecastCents,
      },
      payables: pending.expense,
      receivables: pending.income,
      openInvoices: {
        count: invoices.length,
        remainingCents: invoices.reduce((sum, { summary }) => sum + summary.remainingCents, 0),
        overdueCount: invoices.filter(({ summary }) => summary.overdue).length,
      },
      recent: await this.recent(manager, workspaceId, query),
    };
  }

  /** RF054: receitas e despesas realizadas e saldo no fim de cada mês. */
  async evolution(workspaceId: string, query: EvolutionQuery): Promise<Evolution> {
    const manager = this.dataSource.manager;
    await this.assertFilters(manager, workspaceId, query);
    const end = parseYearMonth(query.month);
    if (!end) throw new RangeError('Mês inválido.');
    const first = yearMonthKey(shiftYearMonth(end, -(query.months - 1)));
    const range = { from: monthBounds(first).from, to: monthBounds(query.month).to };

    const params = new SqlParams();
    const ws = params.add(workspaceId);
    const from = params.add(range.from);
    const to = params.add(range.to);
    const filters = this.factFilters(params, { ...query, status: 'realized' });
    const flows: { month: string; income: string; expense: string }[] = await manager.query(
      `SELECT to_char(f.fact_date, 'YYYY-MM') AS month,
              COALESCE(SUM(f.amount_cents) FILTER (WHERE f.type = 'income'), 0) AS income,
              COALESCE(SUM(f.amount_cents) FILTER (WHERE f.type = 'expense'), 0) AS expense
         FROM finance_facts f
         JOIN categories c ON c.id = f.category_id
        WHERE f.workspace_id = ${ws} AND f.fact_date BETWEEN ${from} AND ${to}
              ${filters.map((filter) => `AND ${filter}`).join(' ')}
        GROUP BY 1`,
      params.values,
    );

    const balances: { month: string; balance: string | null }[] = await manager.query(
      `WITH months AS (
         SELECT to_char(m, 'YYYY-MM') AS month,
                m::date AS first_day,
                LEAST((m + interval '1 month' - interval '1 day')::date, $3::date) AS day
           FROM generate_series($1::date, $2::date, interval '1 month') AS m
       ), scope AS (
         SELECT a.id, a.initial_balance_cents, a.initial_balance_date
           FROM accounts a
          WHERE a.workspace_id = $4 AND a.archived_at IS NULL AND ($5::uuid IS NULL OR a.id = $5)
       )
       SELECT months.month,
              -- Antes da primeira conta (ou em mês futuro) não há saldo: nulo, não zero.
              CASE WHEN months.first_day > $3::date
                     OR NOT EXISTS (SELECT 1 FROM scope s WHERE s.initial_balance_date <= months.day)
                   THEN NULL
                   ELSE COALESCE((SELECT SUM(s.initial_balance_cents) FROM scope s WHERE s.initial_balance_date <= months.day), 0)
            + COALESCE((SELECT SUM(e.amount_cents) FROM account_entries e
                          JOIN scope s ON s.id = e.account_id
                         WHERE e.entry_date <= months.day), 0) END AS balance
         FROM months
        ORDER BY months.month`,
      [range.from, monthBounds(query.month).from, today(), workspaceId, query.accountId ?? null],
    );

    const byMonth = new Map(flows.map((row) => [row.month, row]));
    return {
      months: balances.map((row) => ({
        month: row.month,
        incomeCents: toCents(byMonth.get(row.month)?.income ?? 0),
        expenseCents: toCents(byMonth.get(row.month)?.expense ?? 0),
        endBalanceCents: row.balance === null ? null : toCents(row.balance),
      })),
    };
  }

  /**
   * RF056 / RN020: saldo de hoje + receitas − despesas pendentes − faturas, até o horizonte.
   * Cartão entra pela fatura (restante a pagar), nunca pelas parcelas: sem dupla contagem.
   * Transferências entre contas consideradas se anulam. Vencidos contam como hoje (Q-22).
   */
  async forecast(workspaceId: string, query: ForecastQuery): Promise<Forecast> {
    const manager = this.dataSource.manager;
    await this.assertFilters(manager, workspaceId, query);
    const now = today();
    const until = addDays(now, query.horizon);
    const start = await this.balance(manager, workspaceId, query.accountId, now);
    const deltas = new Map<string, number>();
    const add = (date: string, cents: number) =>
      deltas.set(latest(date, now), (deltas.get(latest(date, now)) ?? 0) + cents);

    const pending: { type: 'income' | 'expense'; fact_date: string; amount_cents: string }[] =
      await manager.query(
        `SELECT f.type, f.fact_date, f.amount_cents
           FROM finance_facts f
           JOIN accounts a ON a.id = f.account_id
          WHERE f.workspace_id = $1 AND f.source = 'pending' AND f.fact_date <= $2
            AND a.archived_at IS NULL AND ($3::uuid IS NULL OR a.id = $3)`,
        [workspaceId, until, query.accountId ?? null],
      );
    let incomeCents = 0;
    let expenseCents = 0;
    const overdue = { count: 0, incomeCents: 0, expenseCents: 0 };
    for (const row of pending) {
      const cents = toCents(row.amount_cents);
      const isIncome = row.type === 'income';
      if (isIncome) incomeCents += cents;
      else expenseCents += cents;
      if (row.fact_date < now) {
        overdue.count += 1;
        if (isIncome) overdue.incomeCents += cents;
        else overdue.expenseCents += cents;
      }
      add(row.fact_date, isIncome ? cents : -cents);
    }

    // RF102: só o que ainda não foi lançado; o já lançado está nos pendentes.
    let recurringIncomeCents = 0;
    let recurringExpenseCents = 0;
    for (const { type, date, amountCents } of await this.recurrences.forecastAccounts(
      manager,
      workspaceId,
      query.accountId,
      until,
    )) {
      if (type === 'income') recurringIncomeCents += amountCents;
      else recurringExpenseCents += amountCents;
      add(date, type === 'income' ? amountCents : -amountCents);
    }
    incomeCents += recurringIncomeCents;
    expenseCents += recurringExpenseCents;

    // Transferências agendadas: só o que cruza a fronteira das contas consideradas.
    const transfers: { date: string; delta: string }[] = await manager.query(
      `SELECT t.date,
              (CASE WHEN dest.id IS NOT NULL THEN t.amount_cents ELSE 0 END)
            - (CASE WHEN src.id IS NOT NULL THEN t.amount_cents ELSE 0 END) AS delta
         FROM transfers t
         LEFT JOIN accounts src ON src.id = t.from_account_id AND src.archived_at IS NULL
                               AND ($3::uuid IS NULL OR src.id = $3)
         LEFT JOIN accounts dest ON dest.id = t.to_account_id AND dest.archived_at IS NULL
                                AND ($3::uuid IS NULL OR dest.id = $3)
        WHERE t.workspace_id = $1 AND t.status = 'scheduled' AND t.date <= $2`,
      [workspaceId, until, query.accountId ?? null],
    );
    let transfersCents = 0;
    for (const row of transfers) {
      const cents = toCents(row.delta);
      if (cents === 0) continue;
      transfersCents += cents;
      add(row.date, cents);
    }

    const cards = await this.cards(manager, workspaceId, query);
    const cardIds = cards.map((card) => card.id);
    const summaries = await this.book.summaries(manager, workspaceId, cardIds);
    const segments = await this.book.segmentsByCard(manager, cardIds);
    const expected = await this.recurrences.forecastCards(manager, cardIds, until);
    let invoicesCents = 0;
    let recordedCents = 0;
    for (const cardId of cardIds) {
      const persisted = summaries.get(cardId) ?? [];
      const future = expected
        .filter((item) => item.cardId === cardId)
        .map(({ date, amountCents }) => ({
          ...invoiceForDate(segments.get(cardId) ?? [], date),
          amountCents,
        }));
      for (const summary of persisted) {
        if (summary.dueDate <= until) recordedCents += summary.remainingCents;
      }
      for (const { dueDate, remainingCents } of this.book.project(persisted, future)) {
        if (dueDate > until || remainingCents === 0) continue;
        invoicesCents += remainingCents;
        if (dueDate < now) {
          overdue.count += 1;
          overdue.expenseCents += remainingCents;
        }
        add(dueDate, -remainingCents);
      }
    }

    const points: ForecastPoint[] = [{ date: now, balanceCents: start }];
    let running = start;
    for (const date of [...deltas.keys()].sort()) {
      running += deltas.get(date) ?? 0;
      if (date === now) points[0] = { date, balanceCents: running };
      else points.push({ date, balanceCents: running });
    }
    if (points.at(-1)?.date !== until) points.push({ date: until, balanceCents: running });
    const lowest = points.reduce((min, point) =>
      point.balanceCents < min.balanceCents ? point : min,
    );

    return {
      horizon: query.horizon,
      from: now,
      to: until,
      startBalanceCents: start,
      endBalanceCents: running,
      incomeCents,
      expenseCents,
      invoicesCents,
      recurringCents: invoicesCents - recordedCents,
      recurringIncomeCents,
      recurringExpenseCents,
      transfersCents,
      overdue,
      lowest,
      points,
    };
  }

  /** RF057 / Q-24: contas e faturas atrasadas e as que vencem nos próximos dias. */
  async upcoming(workspaceId: string, query: UpcomingQuery): Promise<Upcoming> {
    const manager = this.dataSource.manager;
    await this.assertFilters(manager, workspaceId, query);
    const now = today();
    const until = addDays(now, query.days);
    const pending: {
      transaction_id: string;
      type: 'income' | 'expense';
      description: string;
      fact_date: string;
      amount_cents: string;
      account_name: string;
    }[] = await manager.query(
      `SELECT f.transaction_id, f.type, f.description, f.fact_date, f.amount_cents, a.name AS account_name
         FROM finance_facts f
         JOIN accounts a ON a.id = f.account_id
        WHERE f.workspace_id = $1 AND f.source = 'pending' AND f.fact_date <= $2
          AND ($3::uuid IS NULL OR a.id = $3)`,
      [workspaceId, until, query.accountId ?? null],
    );
    const items: UpcomingItem[] = pending.map((row) => ({
      id: `transaction:${row.transaction_id}`,
      kind: row.type,
      description: row.description,
      dueDate: row.fact_date,
      remainingCents: toCents(row.amount_cents),
      overdue: row.fact_date < now,
      sourceName: row.account_name,
      transactionId: row.transaction_id,
      invoiceId: null,
      cardId: null,
    }));
    for (const { summary, card } of await this.openInvoices(manager, workspaceId, query)) {
      if (summary.dueDate > until || !summary.id) continue;
      items.push({
        id: `invoice:${summary.id}`,
        kind: 'invoice',
        description: `Fatura ${card.name}`,
        dueDate: summary.dueDate,
        remainingCents: summary.remainingCents,
        overdue: summary.overdue,
        sourceName: card.name,
        transactionId: null,
        invoiceId: summary.id,
        cardId: card.id,
      });
    }
    items.sort(
      (a, b) => a.dueDate.localeCompare(b.dueDate) || a.description.localeCompare(b.description),
    );
    return { from: now, to: until, items };
  }

  /** Saldo de hoje das contas ativas (Q-23) ou da conta filtrada. */
  private async balance(
    manager: EntityManager,
    workspaceId: string,
    accountId: string | undefined,
    now: string,
  ): Promise<number> {
    const [row]: { balance: string }[] = await manager.query(
      `SELECT COALESCE(SUM(a.initial_balance_cents), 0)
            + COALESCE((SELECT SUM(e.amount_cents) FROM account_entries e
                          JOIN accounts x ON x.id = e.account_id
                         WHERE x.workspace_id = $1 AND x.archived_at IS NULL
                           AND ($2::uuid IS NULL OR x.id = $2) AND e.entry_date <= $3), 0) AS balance
         FROM accounts a
        WHERE a.workspace_id = $1 AND a.archived_at IS NULL AND ($2::uuid IS NULL OR a.id = $2)`,
      [workspaceId, accountId ?? null, now],
    );
    return toCents(row?.balance ?? 0);
  }

  private async pendingObligations(
    manager: EntityManager,
    workspaceId: string,
    query: DashboardQuery,
    current: { from: string; to: string },
    now: string,
  ): Promise<{ income: ObligationTotals; expense: ObligationTotals }> {
    const params = new SqlParams();
    const ws = params.add(workspaceId);
    const from = params.add(current.from);
    const to = params.add(current.to);
    const today = params.add(now);
    const filters = this.factFilters(params, { ...query, status: 'forecast' });
    const rows: {
      type: 'income' | 'expense';
      count: number;
      remaining: string;
      overdue: number;
    }[] = await manager.query(
      `SELECT f.type, COUNT(*)::int AS count, COALESCE(SUM(f.amount_cents), 0) AS remaining,
                COUNT(*) FILTER (WHERE f.fact_date < ${today})::int AS overdue
           FROM finance_facts f
           JOIN categories c ON c.id = f.category_id
          WHERE f.workspace_id = ${ws} AND f.source = 'pending' AND f.fact_date <= ${to}
            AND (f.fact_date >= ${from} OR f.fact_date < ${today})
            ${filters.map((filter) => `AND ${filter}`).join(' ')}
          GROUP BY f.type`,
      params.values,
    );
    const totals = (type: 'income' | 'expense'): ObligationTotals => {
      const row = rows.find((item) => item.type === type);
      return {
        count: row?.count ?? 0,
        remainingCents: toCents(row?.remaining ?? 0),
        overdueCount: row?.overdue ?? 0,
      };
    };
    return { income: totals('income'), expense: totals('expense') };
  }

  /** Faturas com valor a pagar. Filtro por conta: cartões que ela paga por padrão. */
  private async openInvoices(
    manager: EntityManager,
    workspaceId: string,
    filters: { accountId?: string; cardId?: string },
  ): Promise<OpenInvoice[]> {
    const cards = await this.cards(manager, workspaceId, filters);
    const summaries = await this.book.summaries(
      manager,
      workspaceId,
      cards.map((card) => card.id),
    );
    return cards.flatMap((card) =>
      (summaries.get(card.id) ?? [])
        .filter((summary) => summary.remainingCents > 0)
        .map((summary) => ({ summary, card })),
    );
  }

  /** Cartões considerados pelos filtros (por conta: os que a usam para pagar a fatura). */
  private cards(
    manager: EntityManager,
    workspaceId: string,
    filters: { accountId?: string; cardId?: string },
  ): Promise<CardRow[]> {
    return manager.query(
      `SELECT id, name, default_account_id FROM credit_cards
        WHERE workspace_id = $1 AND ($2::uuid IS NULL OR id = $2)
          AND ($3::uuid IS NULL OR default_account_id = $3)`,
      [workspaceId, filters.cardId ?? null, filters.accountId ?? null],
    );
  }

  /** RF058: cinco movimentações mais recentes no saldo das contas. */
  private async recent(
    manager: EntityManager,
    workspaceId: string,
    query: DashboardQuery,
  ): Promise<RecentMovement[]> {
    const params = new SqlParams();
    const conditions = [`e.workspace_id = ${params.add(workspaceId)}`, EFFECTIVE_ENTRY];
    if (query.accountId) conditions.push(`e.account_id = ${params.add(query.accountId)}`);
    if (query.cardId) conditions.push(`inv.card_id = ${params.add(query.cardId)}`);
    if (query.categoryId) {
      const category = params.add(query.categoryId);
      conditions.push(`(c.id = ${category} OR c.parent_id = ${category})`);
    }
    const rows: {
      id: string;
      entry_date: string;
      kind: 'settlement' | 'transfer' | 'adjustment' | 'invoice_payment';
      amount_cents: string;
      account: RecentMovement['account'];
      transaction_id: string | null;
      transaction_type: 'income' | 'expense' | null;
      transaction_description: string | null;
      category: RecentMovement['category'];
      transfer_id: string | null;
      transfer_description: string | null;
      reason: string | null;
      invoice_id: string | null;
      card_name: string | null;
    }[] = await manager.query(
      `SELECT e.id, e.entry_date, e.kind, e.amount_cents, ${accountRefJson('a')} AS account,
              t.id AS transaction_id, t.type AS transaction_type, t.description AS transaction_description,
              CASE WHEN c.id IS NULL THEN NULL ELSE ${categoryRefJson('c', 'p')} END AS category,
              tr.id AS transfer_id, tr.description AS transfer_description,
              ad.reason, inv.id AS invoice_id, cc.name AS card_name
         FROM account_entries e
         JOIN accounts a ON a.id = e.account_id
         LEFT JOIN settlements s ON s.id = e.settlement_id
         LEFT JOIN transactions t ON t.id = s.transaction_id
         LEFT JOIN categories c ON c.id = t.category_id
         LEFT JOIN categories p ON p.id = c.parent_id
         LEFT JOIN transfers tr ON tr.id = e.transfer_id
         LEFT JOIN adjustments ad ON ad.id = e.adjustment_id
         LEFT JOIN invoice_payments ip ON ip.id = e.invoice_payment_id
         LEFT JOIN invoices inv ON inv.id = ip.invoice_id
         LEFT JOIN credit_cards cc ON cc.id = inv.card_id
        WHERE ${conditions.join(' AND ')}
        ORDER BY e.entry_date DESC, e.created_at DESC, e.id DESC
        LIMIT 5`,
      params.values,
    );
    return rows.map((row) => ({
      id: row.id,
      date: row.entry_date,
      kind: row.kind === 'settlement' ? (row.transaction_type ?? 'expense') : row.kind,
      description:
        row.transaction_description ??
        row.transfer_description ??
        (row.kind === 'transfer' ? 'Transferência' : null) ??
        (row.card_name ? `Pagamento da fatura ${row.card_name}` : null) ??
        (row.reason ? `Ajuste: ${row.reason}` : 'Movimentação'),
      amountCents: toCents(row.amount_cents),
      account: row.account,
      category: row.category,
      transactionId: row.transaction_id,
      transferId: row.transfer_id,
      invoiceId: row.invoice_id,
    }));
  }

  /** Filtros sobre a visão de fatos (alias `f`, categoria `c`). */
  private factFilters(params: SqlParams, filters: FactFilters): string[] {
    const result: string[] = [];
    // Conta: só fatos com conta (o cartão não é conta — ADR-057).
    if (filters.accountId) result.push(`f.account_id = ${params.add(filters.accountId)}`);
    if (filters.cardId) result.push(`f.card_id = ${params.add(filters.cardId)}`);
    if (filters.categoryId) {
      const category = params.add(filters.categoryId);
      result.push(`(c.id = ${category} OR c.parent_id = ${category})`);
    }
    if (filters.status && filters.status !== 'all') {
      result.push(`f.status = ${params.add(filters.status)}`);
    }
    return result;
  }

  /** Filtro de outro usuário → 404, como em todo recurso (CT003). */
  private async assertFilters(
    manager: EntityManager,
    workspaceId: string,
    filters: { accountId?: string; cardId?: string; categoryId?: string },
  ): Promise<void> {
    if (
      filters.accountId &&
      !(await manager.exists(Account, { where: { id: filters.accountId, workspaceId } }))
    )
      throw FinanceErrors.notFound('Conta');
    if (
      filters.cardId &&
      !(await manager.exists(CreditCard, { where: { id: filters.cardId, workspaceId } }))
    )
      throw FinanceErrors.notFoundMasculine('Cartão');
    if (
      filters.categoryId &&
      !(await manager.exists(Category, { where: { id: filters.categoryId, workspaceId } }))
    )
      throw FinanceErrors.notFound('Categoria');
  }
}
