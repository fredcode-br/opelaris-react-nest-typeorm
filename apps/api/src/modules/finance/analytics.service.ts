import { Injectable } from '@nestjs/common';
import {
  type CategoryAnalysis,
  type CategoryAnalysisItem,
  type CategoryAnalysisQuery,
  type CategoryFact,
  type DashboardFactsQuery,
  type CategoryFactSource,
  type CategoryRef,
  monthBounds,
} from '@opelaris/shared';
import { DataSource } from 'typeorm';
import { Account, Category, CreditCard } from './entities.js';
import { FinanceErrors } from './finance-errors.js';
import { toCents } from './money.js';
import { categoryRefJson } from './sql.js';

interface SumRow {
  root_id: string;
  category_id: string;
  realized: string;
  forecast: string;
  compare: string;
}

interface FactRow {
  id: string;
  fact_date: string;
  description: string;
  amount_cents: string;
  status: 'realized' | 'forecast';
  source: CategoryFactSource;
  category: CategoryRef;
  transaction_id: string | null;
  purchase_id: string | null;
  invoice_id: string | null;
  installment_number: number | null;
  installments_count: number | null;
  source_name: string | null;
}

/** Gastos e receitas por categoria a partir da visão de fatos (RF133, RN034, ADR-053). */
@Injectable()
export class AnalyticsService {
  constructor(private readonly dataSource: DataSource) {}

  async categories(workspaceId: string, query: CategoryAnalysisQuery): Promise<CategoryAnalysis> {
    const manager = this.dataSource.manager;
    if (
      query.accountId &&
      !(await manager.exists(Account, { where: { id: query.accountId, workspaceId } }))
    )
      throw FinanceErrors.notFound('Conta');
    if (
      query.cardId &&
      !(await manager.exists(CreditCard, { where: { id: query.cardId, workspaceId } }))
    )
      throw FinanceErrors.notFoundMasculine('Cartão');
    const current = monthBounds(query.month);
    const compare = query.compareMonth ? monthBounds(query.compareMonth) : null;
    const rows: SumRow[] = await this.dataSource.query(
      `SELECT COALESCE(c.parent_id, c.id) AS root_id, c.id AS category_id,
              COALESCE(SUM(f.amount_cents) FILTER (
                WHERE f.status = 'realized' AND f.fact_date BETWEEN $3 AND $4), 0) AS realized,
              COALESCE(SUM(f.amount_cents) FILTER (
                WHERE f.status = 'forecast' AND f.fact_date BETWEEN $3 AND $4), 0) AS forecast,
              COALESCE(SUM(f.amount_cents) FILTER (
                WHERE f.status = 'realized' AND f.fact_date BETWEEN $5 AND $6), 0) AS compare
         FROM finance_facts f
         JOIN categories c ON c.id = f.category_id
        WHERE f.workspace_id = $1 AND f.type = $2
          AND (f.fact_date BETWEEN $3 AND $4 OR f.fact_date BETWEEN $5 AND $6)
          AND ($7::uuid IS NULL OR f.account_id = $7)
          AND ($8::uuid IS NULL OR f.card_id = $8)
          AND ($9::text = 'all' OR f.status = $9)
        GROUP BY 1, 2`,
      [
        workspaceId,
        query.type,
        current.from,
        current.to,
        compare?.from ?? '0001-01-01',
        compare?.to ?? '0001-01-01',
        query.accountId ?? null,
        query.cardId ?? null,
        query.status,
      ],
    );
    const sums = rows
      .map((row) => ({
        rootId: row.root_id,
        categoryId: row.category_id,
        realized: toCents(row.realized),
        forecast: toCents(row.forecast),
        compare: toCents(row.compare),
      }))
      .filter((row) => row.realized !== 0 || row.forecast !== 0 || row.compare !== 0);

    const ids = [...new Set(sums.flatMap((row) => [row.rootId, row.categoryId]))];
    const refs = new Map<string, CategoryRef>();
    if (ids.length > 0) {
      const found: { id: string; ref: CategoryRef }[] = await this.dataSource.query(
        `SELECT c.id, ${categoryRefJson('c', 'p')} AS ref
           FROM categories c LEFT JOIN categories p ON p.id = c.parent_id
          WHERE c.workspace_id = $1 AND c.id = ANY($2)`,
        [workspaceId, ids],
      );
      for (const row of found) refs.set(row.id, row.ref);
    }

    const compareValue = (cents: number) => (compare ? cents : null);
    const items = new Map<string, CategoryAnalysisItem>();
    for (const row of sums) {
      const rootRef = refs.get(row.rootId);
      const ref = refs.get(row.categoryId);
      if (!rootRef || !ref) continue;
      const item = items.get(row.rootId) ?? {
        category: rootRef,
        realizedCents: 0,
        forecastCents: 0,
        compareRealizedCents: compareValue(0),
        directRealizedCents: 0,
        directForecastCents: 0,
        children: [],
      };
      item.realizedCents += row.realized;
      item.forecastCents += row.forecast;
      if (item.compareRealizedCents !== null) item.compareRealizedCents += row.compare;
      if (row.categoryId === row.rootId) {
        item.directRealizedCents += row.realized;
        item.directForecastCents += row.forecast;
      } else {
        item.children.push({
          category: ref,
          realizedCents: row.realized,
          forecastCents: row.forecast,
          compareRealizedCents: compareValue(row.compare),
        });
      }
      items.set(row.rootId, item);
    }

    const byValue = (
      a: { realizedCents: number; forecastCents: number; category: CategoryRef },
      b: { realizedCents: number; forecastCents: number; category: CategoryRef },
    ) =>
      b.realizedCents - a.realizedCents ||
      b.forecastCents - a.forecastCents ||
      a.category.name.localeCompare(b.category.name, 'pt-BR');
    const list = [...items.values()].sort(byValue);
    for (const item of list) item.children.sort(byValue);

    return {
      type: query.type,
      month: query.month,
      compareMonth: query.compareMonth ?? null,
      totals: {
        realizedCents: list.reduce((total, item) => total + item.realizedCents, 0),
        forecastCents: list.reduce((total, item) => total + item.forecastCents, 0),
        compareRealizedCents: compare
          ? list.reduce((total, item) => total + (item.compareRealizedCents ?? 0), 0)
          : null,
      },
      items: list,
    };
  }

  /** Lançamentos que compõem a categoria (e subcategorias) no mês — detalhamento. */
  async entries(workspaceId: string, categoryId: string, month: string): Promise<CategoryFact[]> {
    const category = await this.dataSource.manager.findOne(Category, {
      where: { id: categoryId, workspaceId },
    });
    if (!category) throw FinanceErrors.notFound('Categoria');
    return this.facts(workspaceId, { month, categoryId, status: 'all' });
  }

  /**
   * Fatos do mês com os filtros do dashboard (RF060): o que compõe cada indicador.
   * Quem chama garante que os filtros pertencem ao workspace.
   */
  async facts(workspaceId: string, query: DashboardFactsQuery): Promise<CategoryFact[]> {
    const { from, to } = monthBounds(query.month);
    const rows: FactRow[] = await this.dataSource.query(
      `SELECT f.id, f.fact_date, f.description, f.amount_cents, f.status, f.source,
              ${categoryRefJson('c', 'p')} AS category,
              f.transaction_id, f.purchase_id, f.invoice_id,
              COALESCE(f.installment_number, t.installment_number) AS installment_number,
              COALESCE(pu.installments_count, t.installments_count) AS installments_count, COALESCE(a.name, cc.name) AS source_name
         FROM finance_facts f
         JOIN categories c ON c.id = f.category_id
         LEFT JOIN categories p ON p.id = c.parent_id
         LEFT JOIN accounts a ON a.id = f.account_id
         LEFT JOIN credit_cards cc ON cc.id = f.card_id
         LEFT JOIN purchases pu ON pu.id = f.purchase_id
         LEFT JOIN transactions t ON t.id = f.transaction_id
        WHERE f.workspace_id = $1 AND f.fact_date BETWEEN $2 AND $3
          AND ($4::uuid IS NULL OR c.id = $4 OR c.parent_id = $4)
          AND ($5::text IS NULL OR f.type = $5)
          AND ($6::uuid IS NULL OR f.account_id = $6)
          AND ($7::uuid IS NULL OR f.card_id = $7)
          AND ($8::text = 'all' OR f.status = $8)
        ORDER BY f.fact_date DESC, f.status DESC, f.description
        LIMIT 500`,
      [
        workspaceId,
        from,
        to,
        query.categoryId ?? null,
        query.type ?? null,
        query.accountId ?? null,
        query.cardId ?? null,
        query.status,
      ],
    );
    return rows.map((row) => ({
      id: `${row.source}:${row.id}`,
      date: row.fact_date,
      description: row.description,
      amountCents: toCents(row.amount_cents),
      status: row.status,
      source: row.source,
      category: row.category,
      transactionId: row.transaction_id,
      purchaseId: row.purchase_id,
      invoiceId: row.invoice_id,
      installmentNumber: row.installment_number,
      installmentsCount: row.installments_count,
      sourceName: row.source_name ?? '',
    }));
  }
}
