import { Injectable } from '@nestjs/common';
import {
  BUDGET_WARNING_PERCENT,
  type Budget as BudgetDto,
  type BudgetCopyData,
  type BudgetCreateData,
  type BudgetKind,
  type BudgetMonth,
  type BudgetRepeatResult,
  type BudgetUpdateData,
  type CategoryRef,
  type ExpenseLimit,
  type ExpenseLimitStatus,
  yearMonthKey,
  type HistoryEvent,
  type IncomeGoal,
  monthBounds,
  parseYearMonth,
  shiftYearMonth,
} from '@opelaris/shared';
import { DataSource, type EntityManager } from 'typeorm';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { Budget, Category } from './entities.js';
import { assertVersion } from './finance-dates.js';
import { FinanceErrors } from './finance-errors.js';
import { HistoryService } from './history.service.js';
import { toCents } from './money.js';
import { categoryRefJson, isUniqueViolation } from './sql.js';

interface BudgetRow {
  id: string;
  kind: BudgetKind;
  month: string;
  amount_cents: string;
  description: string | null;
  version: number;
  category: CategoryRef;
  has_children: boolean;
  covered_by_parent: boolean;
  realized: string;
  forecast: string;
}

const kindFor = (category: Category): BudgetKind =>
  category.type === 'expense' ? 'expense_limit' : 'income_goal';

/** "2026-12" → "2026-12-01". */
const firstDay = (month: string) => `${month}-01`;

/** Percentual inteiro (arredondado para baixo, nunca negativo). */
const percentOf = (part: number, whole: number) =>
  whole > 0 ? Math.max(0, Math.floor((part * 100) / whole)) : 0;

/** Situação do limite pelo utilizado (Q-19): 80% alerta, 100% atingido, acima excedido (CT019). */
export function expenseLimitStatus(usedCents: number, plannedCents: number): ExpenseLimitStatus {
  if (usedCents > plannedCents) return 'exceeded';
  if (usedCents === plannedCents) return 'reached';
  if (usedCents * 100 >= plannedCents * BUDGET_WARNING_PERCENT) return 'warning';
  return 'within';
}

/** Limites de despesa e metas de receita (LR011), calculados pela visão de fatos. */
@Injectable()
export class BudgetsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly historyLog: HistoryService,
  ) {}

  async month(workspaceId: string, month: string): Promise<BudgetMonth> {
    const { from, to } = monthBounds(month);
    const rows: BudgetRow[] = await this.dataSource.query(
      `SELECT b.id, b.kind, to_char(b.month, 'YYYY-MM') AS month, b.amount_cents, b.description,
              b.version, ${categoryRefJson('c', 'p')} AS category,
              EXISTS (SELECT 1 FROM categories ch WHERE ch.parent_id = c.id) AS has_children,
              EXISTS (SELECT 1 FROM budgets pb
                       WHERE pb.workspace_id = b.workspace_id AND pb.category_id = c.parent_id
                         AND pb.month = b.month AND pb.kind = b.kind) AS covered_by_parent,
              COALESCE((SELECT SUM(f.amount_cents) FROM finance_facts f
                          JOIN categories fc ON fc.id = f.category_id
                         WHERE f.workspace_id = b.workspace_id AND f.status = 'realized'
                           AND (fc.id = c.id OR fc.parent_id = c.id)
                           AND f.fact_date BETWEEN $3 AND $4), 0) AS realized,
              COALESCE((SELECT SUM(f.amount_cents) FROM finance_facts f
                          JOIN categories fc ON fc.id = f.category_id
                         WHERE f.workspace_id = b.workspace_id AND f.status = 'forecast'
                           AND (fc.id = c.id OR fc.parent_id = c.id)
                           AND f.fact_date BETWEEN $3 AND $4), 0) AS forecast
         FROM budgets b
         JOIN categories c ON c.id = b.category_id
         LEFT JOIN categories p ON p.id = c.parent_id
        WHERE b.workspace_id = $1 AND b.month = $2
        ORDER BY lower(COALESCE(p.name, c.name)), c.parent_id NULLS FIRST, lower(c.name)`,
      [workspaceId, firstDay(month), from, to],
    );
    const budgets = rows.map((row) => this.toDto(row));
    const expenseLimits = budgets.filter(
      (item): item is ExpenseLimit => item.kind === 'expense_limit',
    );
    const incomeGoals = budgets.filter((item): item is IncomeGoal => item.kind === 'income_goal');

    // RN027: subcategoria já contida no limite/meta da superior não soma de novo.
    const sum = <T extends BudgetDto>(items: T[], pick: (item: T) => number) =>
      items.filter((item) => !item.coveredByParent).reduce((total, item) => total + pick(item), 0);
    const expensePlanned = sum(expenseLimits, (item) => item.amountCents);
    const used = sum(expenseLimits, (item) => item.usedCents);
    const committed = sum(expenseLimits, (item) => item.committedCents);
    const incomePlanned = sum(incomeGoals, (item) => item.amountCents);
    const received = sum(incomeGoals, (item) => item.receivedCents);

    const previous = this.previousMonth(month);
    const [counted]: { count: number }[] = await this.dataSource.query(
      'SELECT COUNT(*)::int AS count FROM budgets WHERE workspace_id = $1 AND month = $2',
      [workspaceId, firstDay(previous)],
    );

    return {
      month,
      expenseLimits,
      incomeGoals,
      totals: {
        expense: {
          plannedCents: expensePlanned,
          usedCents: used,
          committedCents: committed,
          remainingCents: expensePlanned - used - committed,
        },
        income: {
          plannedCents: incomePlanned,
          receivedCents: received,
          forecastCents: sum(incomeGoals, (item) => item.forecastCents),
          missingCents: incomePlanned - received,
        },
      },
      previousMonthCount: counted?.count ?? 0,
    };
  }

  async get(workspaceId: string, id: string): Promise<BudgetDto> {
    const budget = await this.dataSource.manager.findOne(Budget, { where: { id, workspaceId } });
    if (!budget) throw FinanceErrors.notFoundMasculine('Limite ou meta');
    const month = budget.month.slice(0, 7);
    const found = await this.month(workspaceId, month);
    const dto = [...found.expenseLimits, ...found.incomeGoals].find((item) => item.id === id);
    if (!dto) throw FinanceErrors.notFoundMasculine('Limite ou meta');
    return dto;
  }

  async create(ctx: AuthContext, data: BudgetCreateData): Promise<BudgetDto> {
    const id = await this.write(async (manager) => {
      const category = await this.activeCategory(manager, ctx.workspaceId, data.categoryId);
      const kind = kindFor(category);
      try {
        const budget = await manager.save(
          manager.create(Budget, {
            workspaceId: ctx.workspaceId,
            categoryId: category.id,
            kind,
            month: firstDay(data.month),
            amountCents: data.amountCents,
            description: data.description,
          }),
        );
        await this.historyLog.record(manager, ctx, 'budget', budget.id, 'created', {
          amountCents: data.amountCents,
        });
        return budget.id;
      } catch (error) {
        if (isUniqueViolation(error, 'budgets_unique')) throw FinanceErrors.budgetExists(kind);
        throw error;
      }
    });
    return this.get(ctx.workspaceId, id);
  }

  /** RF108: altera o valor (e a descrição). Categoria e mês não mudam. */
  async update(ctx: AuthContext, id: string, data: BudgetUpdateData): Promise<BudgetDto> {
    await this.write(async (manager) => {
      const budget = await this.load(manager, ctx.workspaceId, id);
      assertVersion(budget.version, data.version);
      const fields = { amountCents: data.amountCents, description: data.description };
      const changes = this.historyLog.diff(budget, fields);
      if (Object.keys(changes).length > 0) {
        Object.assign(budget, fields);
        await manager.save(budget);
        await this.historyLog.record(manager, ctx, 'budget', id, 'updated', changes);
      }
    });
    return this.get(ctx.workspaceId, id);
  }

  async remove(ctx: AuthContext, id: string): Promise<void> {
    await this.write(async (manager) => {
      const budget = await this.load(manager, ctx.workspaceId, id);
      await manager.delete(Budget, { id: budget.id, workspaceId: ctx.workspaceId });
      await this.historyLog.record(manager, ctx, 'budget', id, 'deleted', {
        amountCents: budget.amountCents,
      });
    });
  }

  /** RF109 / Q-21: repete nos N meses seguintes sem alterar meses que já têm valor. */
  async repeat(ctx: AuthContext, id: string, months: number): Promise<BudgetRepeatResult> {
    return this.write(async (manager) => {
      const budget = await this.load(manager, ctx.workspaceId, id);
      await this.activeCategory(manager, ctx.workspaceId, budget.categoryId);
      const start = parseYearMonth(budget.month.slice(0, 7));
      if (!start) throw new RangeError('Mês inválido.');
      let created = 0;
      for (let offset = 1; offset <= months; offset += 1) {
        const target = yearMonthKey(shiftYearMonth(start, offset));
        const inserted: { id: string }[] = await manager.query(
          `INSERT INTO budgets (workspace_id, category_id, kind, month, amount_cents, description)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT ON CONSTRAINT budgets_unique DO NOTHING
           RETURNING id`,
          [
            ctx.workspaceId,
            budget.categoryId,
            budget.kind,
            firstDay(target),
            budget.amountCents,
            budget.description,
          ],
        );
        for (const row of inserted) {
          created += 1;
          await this.historyLog.record(manager, ctx, 'budget', row.id, 'created', {
            amountCents: budget.amountCents,
            repeatedFrom: budget.month.slice(0, 7),
          });
        }
      }
      return { created, skipped: months - created };
    });
  }

  /** Q-21: copia os limites e metas do mês anterior (categorias ativas), sem sobrescrever. */
  async copyFromPrevious(ctx: AuthContext, data: BudgetCopyData): Promise<BudgetRepeatResult> {
    return this.write(async (manager) => {
      const previous = this.previousMonth(data.month);
      const [source]: { count: number }[] = await manager.query(
        'SELECT COUNT(*)::int AS count FROM budgets WHERE workspace_id = $1 AND month = $2',
        [ctx.workspaceId, firstDay(previous)],
      );
      const inserted: { id: string; amount_cents: string }[] = await manager.query(
        `INSERT INTO budgets (workspace_id, category_id, kind, month, amount_cents, description)
         SELECT b.workspace_id, b.category_id, b.kind, $3, b.amount_cents, b.description
           FROM budgets b
           JOIN categories c ON c.id = b.category_id
          WHERE b.workspace_id = $1 AND b.month = $2 AND c.archived_at IS NULL
         ON CONFLICT ON CONSTRAINT budgets_unique DO NOTHING
         RETURNING id, amount_cents`,
        [ctx.workspaceId, firstDay(previous), firstDay(data.month)],
      );
      for (const row of inserted) {
        await this.historyLog.record(manager, ctx, 'budget', row.id, 'created', {
          amountCents: toCents(row.amount_cents),
          repeatedFrom: previous,
        });
      }
      return { created: inserted.length, skipped: (source?.count ?? 0) - inserted.length };
    });
  }

  history(ctx: AuthContext, id: string): Promise<HistoryEvent[]> {
    return this.dataSource.transaction(async (manager) => {
      await this.load(manager, ctx.workspaceId, id, false);
      return this.historyLog.list(manager, ctx.workspaceId, 'budget', id);
    });
  }

  private toDto(row: BudgetRow): BudgetDto {
    const planned = toCents(row.amount_cents);
    const realized = toCents(row.realized);
    const forecast = toCents(row.forecast);
    const base = {
      id: row.id,
      category: row.category,
      month: row.month,
      amountCents: planned,
      description: row.description,
      includesSubcategories: row.category.parentName === null && row.has_children,
      coveredByParent: row.covered_by_parent,
      percent: percentOf(realized, planned),
      version: row.version,
    };
    if (row.kind === 'expense_limit') {
      return {
        ...base,
        kind: 'expense_limit',
        usedCents: realized,
        committedCents: forecast,
        remainingCents: planned - realized - forecast,
        status: expenseLimitStatus(realized, planned),
      };
    }
    return {
      ...base,
      kind: 'income_goal',
      receivedCents: realized,
      forecastCents: forecast,
      missingCents: planned - realized,
      status: realized >= planned ? 'achieved' : 'in_progress',
    };
  }

  private previousMonth(month: string): string {
    const parsed = parseYearMonth(month);
    if (!parsed) throw new RangeError('Mês inválido.');
    return yearMonthKey(shiftYearMonth(parsed, -1));
  }

  private async activeCategory(
    manager: EntityManager,
    workspaceId: string,
    id: string,
  ): Promise<Category> {
    const category = await manager.findOne(Category, { where: { id, workspaceId } });
    if (!category) throw FinanceErrors.notFound('Categoria');
    if (category.archivedAt) throw FinanceErrors.categoryArchived();
    return category;
  }

  private async load(
    manager: EntityManager,
    workspaceId: string,
    id: string,
    lock = true,
  ): Promise<Budget> {
    const budget = await manager.findOne(Budget, {
      where: { id, workspaceId },
      ...(lock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });
    if (!budget) throw FinanceErrors.notFoundMasculine('Limite ou meta');
    return budget;
  }

  private write<T>(work: (manager: EntityManager) => Promise<T>): Promise<T> {
    return this.dataSource.transaction(work);
  }
}
