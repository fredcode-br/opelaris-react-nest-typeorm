import { Injectable } from '@nestjs/common';
import type {
  Category as CategoryDto,
  CategoryCreateData,
  CategoryDeleteData,
  CategoryType,
  CategoryUpdateData,
  HistoryEvent,
} from '@opelaris/shared';
import { DataSource, type EntityManager, In } from 'typeorm';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { Budget, Category } from './entities.js';
import { assertVersion } from './finance-dates.js';
import { FinanceErrors } from './finance-errors.js';
import { HistoryService } from './history.service.js';
import { isCheckViolation, isUniqueViolation } from './sql.js';

interface CategoryRow {
  id: string;
  parent_id: string | null;
  type: CategoryType;
  name: string;
  color: CategoryDto['color'];
  icon: CategoryDto['icon'];
  description: string | null;
  is_system: boolean;
  archived: boolean;
  transaction_count: number;
  version: number;
}

/** Categorias de receita e despesa com um nível de subcategorias (LR003). */
@Injectable()
export class CategoriesService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly historyLog: HistoryService,
  ) {}

  /** Árvore: principais em ordem alfabética, "Outros" por último, filhas dentro de cada uma. */
  async list(workspaceId: string, manager = this.dataSource.manager): Promise<CategoryDto[]> {
    const rows: CategoryRow[] = await manager.query(
      `SELECT c.id, c.parent_id, c.type, c.name, c.color, c.icon, c.description, c.is_system,
              c.archived_at IS NOT NULL AS archived, c.version,
              (SELECT COUNT(*)::int FROM transactions t WHERE t.category_id = c.id)
                + (SELECT COUNT(*)::int FROM purchases pu WHERE pu.category_id = c.id)
                + (SELECT COUNT(*)::int FROM invoice_items it WHERE it.category_id = c.id AND it.kind = 'charge')
                + (SELECT COUNT(*)::int FROM recurrences r WHERE r.category_id = c.id)
                AS transaction_count
         FROM categories c
        WHERE c.workspace_id = $1
        ORDER BY c.is_system, lower(c.name)`,
      [workspaceId],
    );
    const byId = new Map<string, CategoryDto>();
    for (const row of rows) {
      byId.set(row.id, {
        id: row.id,
        name: row.name,
        type: row.type,
        parentId: row.parent_id,
        color: row.color,
        icon: row.icon,
        description: row.description,
        isSystem: row.is_system,
        archived: row.archived,
        transactionCount: row.transaction_count,
        version: row.version,
        children: [],
      });
    }
    const roots: CategoryDto[] = [];
    for (const category of byId.values()) {
      const parent = category.parentId ? byId.get(category.parentId) : undefined;
      if (parent) parent.children.push(category);
      else roots.push(category);
    }
    return roots;
  }

  async get(
    workspaceId: string,
    id: string,
    manager = this.dataSource.manager,
  ): Promise<CategoryDto> {
    const all = await this.list(workspaceId, manager);
    for (const root of all) {
      if (root.id === id) return root;
      const child = root.children.find((item) => item.id === id);
      if (child) return child;
    }
    throw FinanceErrors.notFound('Categoria');
  }

  async load(
    manager: EntityManager,
    workspaceId: string,
    id: string,
    lock = false,
  ): Promise<Category> {
    const category = await manager.findOne(Category, {
      where: { id, workspaceId },
      ...(lock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });
    if (!category) throw FinanceErrors.notFound('Categoria');
    return category;
  }

  /** Categoria válida para classificar um lançamento do tipo indicado (RF034). */
  async assertUsable(
    manager: EntityManager,
    workspaceId: string,
    id: string,
    type: CategoryType,
    path = 'categoryId',
  ): Promise<Category> {
    const category = await manager.findOne(Category, { where: { id, workspaceId } });
    if (!category) {
      throw FinanceErrors.notFound('Categoria');
    }
    if (category.type !== type) throw FinanceErrors.categoryTypeMismatch(path);
    if (category.archivedAt) throw FinanceErrors.categoryArchived(path);
    return category;
  }

  async create(ctx: AuthContext, data: CategoryCreateData): Promise<CategoryDto> {
    return this.write(async (manager) => {
      if (data.parentId)
        await this.assertParent(manager, ctx.workspaceId, data.parentId, data.type);
      const category = await manager.save(
        manager.create(Category, {
          ...data,
          workspaceId: ctx.workspaceId,
          isSystem: false,
          archivedAt: null,
        }),
      );
      await this.historyLog.record(manager, ctx, 'category', category.id, 'created');
      return this.get(ctx.workspaceId, category.id, manager);
    });
  }

  async update(ctx: AuthContext, id: string, data: CategoryUpdateData): Promise<CategoryDto> {
    return this.write(async (manager) => {
      const category = await this.load(manager, ctx.workspaceId, id, true);
      assertVersion(category.version, data.version);
      const { version: _version, ...fields } = data;

      if (
        category.isSystem &&
        (fields.name !== category.name || fields.type !== category.type || fields.parentId !== null)
      ) {
        throw FinanceErrors.categorySystem();
      }
      if (fields.type !== category.type) {
        const [usage] = await this.usage(manager, [id]);
        const budgets = await manager.countBy(Budget, { categoryId: id });
        if ((usage?.transactions ?? 0) > 0 || (usage?.children ?? 0) > 0 || budgets > 0) {
          throw FinanceErrors.categoryTypeLocked();
        }
      }
      if (fields.parentId && fields.parentId !== category.parentId) {
        if (fields.parentId === id) throw FinanceErrors.categoryLevel();
        await this.assertParent(manager, ctx.workspaceId, fields.parentId, fields.type);
      }

      const changes = this.historyLog.diff(category, fields);
      if (Object.keys(changes).length > 0) {
        Object.assign(category, fields);
        await manager.save(category);
        await this.historyLog.record(manager, ctx, 'category', id, 'updated', changes);
      }
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  /**
   * Arquivar some das listas de seleção e mantém o histórico (RF025). Arquivar uma principal
   * arquiva as subcategorias; reativar uma subcategoria exige a principal ativa.
   */
  async setArchived(ctx: AuthContext, id: string, archived: boolean): Promise<CategoryDto> {
    return this.dataSource.transaction(async (manager) => {
      const category = await this.load(manager, ctx.workspaceId, id, true);
      if (category.isSystem) throw FinanceErrors.categorySystem();
      if (Boolean(category.archivedAt) === archived) return this.get(ctx.workspaceId, id, manager);

      if (!archived && category.parentId) {
        const parent = await this.load(manager, ctx.workspaceId, category.parentId);
        if (parent.archivedAt) {
          throw FinanceErrors.invalidState(`Reative antes a categoria principal "${parent.name}".`);
        }
      }
      const now = new Date();
      category.archivedAt = archived ? now : null;
      await manager.save(category);
      await this.historyLog.record(
        manager,
        ctx,
        'category',
        id,
        archived ? 'archived' : 'unarchived',
      );
      if (archived) {
        const children = await manager.find(Category, {
          where: { parentId: id, workspaceId: ctx.workspaceId },
        });
        for (const child of children.filter((item) => !item.archivedAt)) {
          child.archivedAt = now;
          await manager.save(child);
          await this.historyLog.record(manager, ctx, 'category', child.id, 'archived');
        }
      }
      return this.get(ctx.workspaceId, id, manager);
    });
  }

  /**
   * RF024: com lançamentos, exige uma categoria de destino (mesmo tipo, ativa); com
   * subcategorias, exige movê-las antes. "Outros" nunca é excluída (RN017).
   */
  async remove(ctx: AuthContext, id: string, data: CategoryDeleteData): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const category = await this.load(manager, ctx.workspaceId, id, true);
      if (category.isSystem) throw FinanceErrors.categorySystem();
      const [usage] = await this.usage(manager, [id]);
      if ((usage?.children ?? 0) > 0) throw FinanceErrors.categoryHasChildren();

      const count = usage?.transactions ?? 0;
      if (count > 0) {
        if (!data.reassignToId) throw FinanceErrors.categoryInUse();
        if (data.reassignToId === id) throw FinanceErrors.reassignInvalid();
        const target = await manager.findOne(Category, {
          where: { id: data.reassignToId, workspaceId: ctx.workspaceId },
        });
        if (!target || target.type !== category.type || target.archivedAt) {
          throw FinanceErrors.reassignInvalid();
        }
        const [affected]: [{ id: string }[], number] = await manager.query(
          `UPDATE transactions SET category_id = $1, updated_at = now(), version = version + 1
            WHERE workspace_id = $2 AND category_id = $3 RETURNING id`,
          [target.id, ctx.workspaceId, id],
        );
        for (const row of affected) {
          await this.historyLog.record(manager, ctx, 'transaction', row.id, 'updated', {
            categoryId: { from: id, to: target.id },
          });
        }
        // Compras no cartão e itens de fatura (parcelas, encargos, créditos) acompanham.
        const [purchases]: [{ id: string }[], number] = await manager.query(
          `UPDATE purchases SET category_id = $1, updated_at = now(), version = version + 1
            WHERE workspace_id = $2 AND category_id = $3 RETURNING id`,
          [target.id, ctx.workspaceId, id],
        );
        for (const row of purchases) {
          await this.historyLog.record(manager, ctx, 'purchase', row.id, 'updated', {
            categoryId: { from: id, to: target.id },
          });
        }
        await manager.query(
          'UPDATE invoice_items SET category_id = $1 WHERE workspace_id = $2 AND category_id = $3',
          [target.id, ctx.workspaceId, id],
        );
        const [recurrences]: [{ id: string }[], number] = await manager.query(
          `UPDATE recurrences SET category_id = $1, updated_at = now(), version = version + 1
            WHERE workspace_id = $2 AND category_id = $3 RETURNING id`,
          [target.id, ctx.workspaceId, id],
        );
        for (const row of recurrences) {
          await this.historyLog.record(manager, ctx, 'recurrence', row.id, 'updated', {
            categoryId: { from: id, to: target.id },
          });
        }
        await this.historyLog.record(manager, ctx, 'category', target.id, 'reassigned', {
          count: affected.length + purchases.length + recurrences.length,
          fromName: category.name,
        });
      }
      await manager.delete(Category, { id, workspaceId: ctx.workspaceId });
    });
  }

  history(ctx: AuthContext, id: string): Promise<HistoryEvent[]> {
    return this.dataSource.transaction(async (manager) => {
      await this.load(manager, ctx.workspaceId, id);
      return this.historyLog.list(manager, ctx.workspaceId, 'category', id);
    });
  }

  /** Ids de uma categoria e das suas subcategorias (filtro RF036). */
  async withChildren(manager: EntityManager, workspaceId: string, id: string): Promise<string[]> {
    const rows = await manager.find(Category, {
      select: { id: true },
      where: [
        { id, workspaceId },
        { parentId: id, workspaceId },
      ],
    });
    return rows.map((row) => row.id);
  }

  private async assertParent(
    manager: EntityManager,
    workspaceId: string,
    parentId: string,
    type: CategoryType,
  ): Promise<void> {
    const parent = await manager.findOne(Category, { where: { id: parentId, workspaceId } });
    if (!parent) throw FinanceErrors.notFound('Categoria superior');
    if (parent.parentId || parent.isSystem) throw FinanceErrors.categoryLevel();
    if (parent.type !== type) throw FinanceErrors.categoryTypeMismatch('parentId');
    if (parent.archivedAt) throw FinanceErrors.categoryArchived('parentId');
  }

  private async usage(
    manager: EntityManager,
    ids: string[],
  ): Promise<{ id: string; transactions: number; children: number }[]> {
    const [row]: { total: number }[] = await manager.query(
      `SELECT (SELECT COUNT(*) FROM transactions WHERE category_id = ANY($1))::int
             + (SELECT COUNT(*) FROM purchases WHERE category_id = ANY($1))::int
             + (SELECT COUNT(*) FROM recurrences WHERE category_id = ANY($1))::int
             + (SELECT COUNT(*) FROM invoice_items WHERE category_id = ANY($1))::int AS total`,
      [ids],
    );
    const transactions = row?.total ?? 0;
    const children = await manager.countBy(Category, { parentId: In(ids) });
    return [{ id: ids[0] ?? '', transactions, children }];
  }

  private async write<T>(work: (manager: EntityManager) => Promise<T>): Promise<T> {
    try {
      return await this.dataSource.transaction(work);
    } catch (error) {
      if (isUniqueViolation(error, 'categories_name_unique'))
        throw FinanceErrors.categoryNameInUse();
      if (isCheckViolation(error, 'categories_one_level')) throw FinanceErrors.categoryLevel();
      if (isCheckViolation(error, 'categories_parent_type')) {
        throw FinanceErrors.categoryTypeMismatch('parentId');
      }
      throw error;
    }
  }
}
