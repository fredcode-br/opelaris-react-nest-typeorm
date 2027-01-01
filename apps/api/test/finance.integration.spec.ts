import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  addDays,
  type Account,
  type AccountList,
  type Category,
  DEFAULT_TIMEZONE,
  type HistoryEvent,
  type Statement,
  todayInTimezone,
  type TransactionDetail,
  type TransactionList,
  type Transfer,
} from '@opelaris/shared';
import { DataSource, type QueryRunner } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DefaultCategories1799107200000 } from '../src/database/migrations/1799107200000-default-categories.js';
import { VehiclesAndTransport1799193600000 } from '../src/database/migrations/1799193600000-vehicles-and-transport.js';
import { EssentialAndOptionalPlans1799280000000 } from '../src/database/migrations/1799280000000-essential-and-optional-plans.js';
import { FinalCategories1799366400000 } from '../src/database/migrations/1799366400000-final-categories.js';
import { authed, count, errorCode, registerUser } from './support/auth-helpers.js';
import { createTestApp } from './support/create-test-app.js';

const today = () => todayInTimezone(DEFAULT_TIMEZONE);
const START = '2026-01-01';

describe('Núcleo financeiro (integração com PostgreSQL)', () => {
  let app: NestExpressApplication;
  let db: DataSource;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get(DataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  /** Usuário novo com helpers da API e as categorias padrão. */
  async function setup() {
    const user = await registerUser(app);
    const api = authed(app, user.accessToken);
    const categories = (await api.get('/api/v1/categories').expect(200)).body as Category[];
    const find = (type: 'income' | 'expense', name: string) => {
      // O mesmo nome pode ser principal e subcategoria de outra: a principal vence.
      const roots = categories.filter((item) => item.type === type);
      const main = roots.find((item) => item.name === name);
      if (main) return main;
      for (const root of roots) {
        const child = root.children.find((item) => item.name === name);
        if (child) return child;
      }
      throw new Error(`Categoria ${name} ausente`);
    };
    const createAccount = async (
      name: string,
      initialBalanceCents = 0,
      initialBalanceDate = START,
    ) =>
      (
        await api
          .post('/api/v1/accounts')
          .send({
            name,
            type: 'checking',
            initialBalanceCents,
            initialBalanceDate,
            color: 'blue',
            icon: 'landmark',
          })
          .expect(201)
      ).body as Account;
    const balance = async (id: string) =>
      ((await api.get(`/api/v1/accounts/${id}`).expect(200)).body as Account).balanceCents;
    const createTransaction = (body: Record<string, unknown>) =>
      api.post('/api/v1/transactions').send({
        type: 'expense',
        description: 'Despesa',
        date: today(),
        dueDate: today(),
        ...body,
      });
    return { user, api, categories, find, createAccount, balance, createTransaction };
  }

  /** Saldo = inicial + Σ ledger, recalculado direto no banco (ADR-008). */
  async function ledgerBalance(accountId: string): Promise<number> {
    const [row] = (await db.query(
      `SELECT a.initial_balance_cents + COALESCE(SUM(e.amount_cents), 0) AS balance
         FROM accounts a LEFT JOIN account_entries e ON e.account_id = a.id
        WHERE a.id = $1 GROUP BY a.id`,
      [accountId],
    )) as { balance: string }[];
    return Number(row?.balance);
  }

  describe('categorias (LR003, CT006)', () => {
    it('cria as categorias padrão no cadastro, com "Outros" por tipo', async () => {
      const { categories, find } = await setup();
      expect(find('expense', 'Supermercado').parentId).toBe(find('expense', 'Alimentação').id);
      const system = categories.filter((item) => item.isSystem);
      expect(system.map((item) => item.type).sort()).toEqual(['expense', 'income']);
      expect(system.every((item) => item.name === 'Outros')).toBe(true);
    });

    it('rejeita nome duplicado no mesmo tipo e nível, sem diferenciar maiúsculas', async () => {
      const { api, find } = await setup();
      const parent = find('expense', 'Casa e Moradia');
      const body = {
        name: 'aluguel',
        type: 'expense',
        parentId: parent.id,
        color: 'blue',
        icon: 'house',
      };
      const duplicate = await api.post('/api/v1/categories').send(body).expect(409);
      expect(errorCode(duplicate)).toBe('NAME_IN_USE');
      // Mesmo nome em outro nível é permitido.
      await api
        .post('/api/v1/categories')
        .send({ ...body, parentId: null })
        .expect(201);
    });

    it('permite só um nível de subcategorias, do mesmo tipo', async () => {
      const { api, find } = await setup();
      const child = find('expense', 'Aluguel');
      const deep = await api
        .post('/api/v1/categories')
        .send({ name: 'Neta', type: 'expense', parentId: child.id, color: 'blue', icon: 'house' })
        .expect(422);
      expect(errorCode(deep)).toBe('CATEGORY_LEVEL');
      const mixed = await api
        .post('/api/v1/categories')
        .send({
          name: 'Mista',
          type: 'income',
          parentId: find('expense', 'Casa e Moradia').id,
          color: 'blue',
          icon: 'house',
        })
        .expect(422);
      expect(errorCode(mixed)).toBe('CATEGORY_TYPE_MISMATCH');
    });

    it('"Outros" não pode ser arquivada, renomeada nem excluída', async () => {
      const { api, categories } = await setup();
      const others = categories.find((item) => item.isSystem && item.type === 'expense');
      if (!others) throw new Error('sem Outros');
      await api.post(`/api/v1/categories/${others.id}/archive`).expect(422);
      await api.delete(`/api/v1/categories/${others.id}`).expect(422);
      await api
        .put(`/api/v1/categories/${others.id}`)
        .send({
          name: 'Diversos',
          type: 'expense',
          color: 'slate',
          icon: 'circle-ellipsis',
          version: others.version,
        })
        .expect(422);
      // Cor e ícone podem mudar.
      await api
        .put(`/api/v1/categories/${others.id}`)
        .send({
          name: 'Outros',
          type: 'expense',
          color: 'rose',
          icon: 'gift',
          version: others.version,
        })
        .expect(200);
    });

    it('arquivada some da seleção, mas permanece nos lançamentos (histórico)', async () => {
      const { api, find, createAccount, createTransaction } = await setup();
      const account = await createAccount('Conta');
      const category = find('expense', 'Lazer');
      const created = await createTransaction({
        amountCents: 1000,
        categoryId: category.id,
        accountId: account.id,
      }).expect(201);
      await api.post(`/api/v1/categories/${category.id}/archive`).expect(200);
      const blocked = await createTransaction({
        amountCents: 1000,
        categoryId: category.id,
        accountId: account.id,
      }).expect(422);
      expect(errorCode(blocked)).toBe('CATEGORY_ARCHIVED');
      const detail = (
        await api.get(`/api/v1/transactions/${(created.body as TransactionDetail).id}`).expect(200)
      ).body as TransactionDetail;
      expect(detail.category).toMatchObject({ id: category.id, archived: true });
    });

    it('excluir com lançamentos exige reclassificar para categoria do mesmo tipo', async () => {
      const { api, find, createAccount, createTransaction } = await setup();
      const account = await createAccount('Conta');
      const source = find('expense', 'Faculdade');
      const target = find('expense', 'Compras');
      const created = (
        await createTransaction({
          amountCents: 500,
          categoryId: source.id,
          accountId: account.id,
        }).expect(201)
      ).body as TransactionDetail;
      const inUse = await api.delete(`/api/v1/categories/${source.id}`).expect(409);
      expect(errorCode(inUse)).toBe('CATEGORY_IN_USE');
      await api
        .post(`/api/v1/categories/${source.id}/delete`)
        .send({ reassignToId: find('income', 'Salário').id })
        .expect(422);
      await api
        .post(`/api/v1/categories/${source.id}/delete`)
        .send({ reassignToId: target.id })
        .expect(204);
      const moved = (await api.get(`/api/v1/transactions/${created.id}`).expect(200))
        .body as TransactionDetail;
      expect(moved.category.id).toBe(target.id);
    });

    it('com subcategorias, a exclusão é bloqueada; arquivar a principal arquiva as filhas', async () => {
      const { api, find } = await setup();
      const parent = find('expense', 'Veículos e Transporte');
      await api.delete(`/api/v1/categories/${parent.id}`).expect(409);
      await api.post(`/api/v1/categories/${parent.id}/archive`).expect(200);
      const child = (await api.get(`/api/v1/categories/${parent.children[0]?.id}`).expect(200))
        .body as Category;
      expect(child.archived).toBe(true);
      await api.post(`/api/v1/categories/${child.id}/unarchive`).expect(409);
    });
  });

  describe('lista padrão do PO (Q-40, Q-43)', () => {
    it('cadastro: 22 principais de despesa, 11 de receita e subcategorias também em "Outros"', async () => {
      const { api, categories, find } = await setup();
      const roots = (type: string) => categories.filter((item) => item.type === type);
      expect(roots('expense')).toHaveLength(22);
      expect(roots('income').map((item) => item.name)).toEqual([
        'Empréstimos',
        'Empréstimos a Terceiros',
        'Freelancer',
        'Hora Extra',
        'Reembolsos',
        'Renda Extra',
        'Rendimentos',
        'Salário',
        'Serviços',
        'Vendas',
        'Outros',
      ]);
      const others = find('expense', 'Outros');
      expect(others.children.map((item) => item.name).sort()).toEqual([
        'Ajustes',
        'Despesas Diversas',
        'Imprevistos',
        'Não Classificado',
      ]);
      expect(categories.reduce((total, root) => total + root.children.length, 0)).toBe(178);
      await api
        .post('/api/v1/categories')
        .send({
          name: 'Perdas',
          type: 'expense',
          parentId: others.id,
          color: 'slate',
          icon: 'circle-ellipsis',
        })
        .expect(201);
    });

    it('migration: as antigas viram as equivalentes, com os lançamentos, e nada do usuário muda', async () => {
      const owner = await registerUser(app);
      const runner = db.createQueryRunner();
      await runner.connect();
      await runner.startTransaction();
      try {
        const migration = new DefaultCategories1799107200000();
        await migration.down(runner);
        const [workspace] = (await runner.query(
          "INSERT INTO workspaces (name, owner_user_id) VALUES ('Antigo', $1) RETURNING id",
          [owner.user.id],
        )) as { id: string }[];
        const ws = workspace?.id ?? '';
        await runner.query('SELECT seed_default_categories($1)', [ws]);
        const list = async () =>
          (await runner.query(
            `SELECT c.id, concat_ws(' › ', p.name, c.name) AS path, c.archived_at IS NOT NULL AS archived,
                    c.color, c.icon
               FROM categories c LEFT JOIN categories p ON p.id = c.parent_id
              WHERE c.workspace_id = $1`,
            [ws],
          )) as { id: string; path: string; archived: boolean; color: string; icon: string }[];
        const before = new Map((await list()).map((item) => [item.path, item.id]));
        const idOf = (path: string) => before.get(path) ?? '';

        // Uso real: um limite em "Compras"; "Vendas" sem uso; uma categoria criada pelo usuário.
        await runner.query(
          `INSERT INTO budgets (workspace_id, category_id, kind, month, amount_cents)
           VALUES ($1, $2, 'expense_limit', '2027-01-01', 1000)`,
          [ws, idOf('Compras')],
        );
        await runner.query(
          `INSERT INTO categories (workspace_id, type, name, color, icon, parent_id) VALUES
             ($1, 'expense', 'Pets', 'amber', 'dog', NULL),
             ($1, 'expense', 'freelancer', 'amber', 'dog', NULL),
             ($1, 'income', 'freelancer', 'amber', 'dog', NULL),
             ($1, 'expense', 'Cartório', 'slate', 'receipt', $2)`,
          [ws, idOf('Impostos')],
        );
        await runner.query("UPDATE categories SET color = 'pink' WHERE id = $1", [
          idOf('Saúde › Farmácia'),
        ]);
        await runner.query('UPDATE categories SET archived_at = now() WHERE id = $1', [
          idOf('Lazer'),
        ]);

        await migration.up(runner);
        const after = await list();
        const byId = new Map(after.map((item) => [item.id, item]));
        const now = (path: string) => byId.get(idOf(path));

        expect(now('Moradia')?.path).toBe('Habitação');
        expect(now('Moradia › Aluguel')?.path).toBe('Habitação › Aluguel');
        expect(now('Moradia › Energia')?.path).toBe('Despesas Domésticas › Energia');
        expect(now('Transporte › Manutenção')).toMatchObject({
          path: 'Veículos › Manutenção',
          color: 'violet',
        });
        expect(now('Saúde › Farmácia')).toMatchObject({
          path: 'Saúde › Medicamentos',
          color: 'pink',
        });
        expect(now('Tarifas bancárias')?.path).toBe('Taxas e Impostos › Taxas Bancárias');
        expect(now('Juros e encargos')?.path).toBe('Dívidas e Empréstimos › Juros');
        // Com uso ou com subcategoria do usuário, continuam disponíveis; sem uso, saem das opções.
        expect(now('Compras')).toMatchObject({ path: 'Compras', archived: false });
        expect(now('Impostos')).toMatchObject({ path: 'Impostos', archived: false });
        expect(now('Vendas')).toMatchObject({ path: 'Vendas', archived: true });
        // O usuário já tinha "freelancer": a antiga não toma o lugar dela.
        expect(now('Trabalho autônomo')).toMatchObject({
          path: 'Trabalho autônomo',
          archived: true,
        });
        expect(now('Lazer')?.archived).toBe(false);
        expect(after.find((item) => item.path === 'Pets')?.archived).toBe(false);

        // Toda a lista nova existe e está disponível, sem repetir nada.
        const [missing] = (await runner.query(
          `SELECT COUNT(*)::int AS total FROM default_categories() d
            WHERE NOT EXISTS (
              SELECT 1 FROM categories c LEFT JOIN categories p ON p.id = c.parent_id
               WHERE c.workspace_id = $1 AND c.type = d.type AND c.archived_at IS NULL
                 AND lower(c.name) = lower(d.name)
                 AND lower(p.name) IS NOT DISTINCT FROM lower(d.parent_name))`,
          [ws],
        )) as { total: number }[];
        expect(missing?.total).toBe(0);
        const [history] = (await runner.query(
          `SELECT changes FROM audit_events WHERE entity_id = $1 AND action = 'updated'`,
          [idOf('Moradia')],
        )) as { changes: unknown }[];
        expect(history?.changes).toEqual({ name: { from: 'Moradia', to: 'Habitação' } });

        // Aplicar de novo não muda nada.
        await migration.down(runner);
        await migration.up(runner);
        const paths = (items: { path: string }[]) => items.map((item) => item.path).sort();
        expect(paths(await list())).toEqual(paths(after));
      } finally {
        await runner.rollbackTransaction();
        await runner.release();
      }
    });
  });

  it('Q-43: a lista final substitui a anterior e nenhum lançamento se perde', async () => {
    const { user, createAccount } = await setup();
    const account = await createAccount('Conta', 0);
    const runner = db.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      const [workspace] = (await runner.query(
        'SELECT id FROM workspaces WHERE owner_user_id = $1',
        [user.user.id],
      )) as { id: string }[];
      const ws = workspace?.id ?? '';
      const migration = new FinalCategories1799366400000();
      await migration.down(runner);
      for (const level of ['IS NOT NULL', 'IS NULL']) {
        await runner.query(
          `DELETE FROM categories WHERE workspace_id = $1 AND parent_id ${level}`,
          [ws],
        );
      }
      await runner.query('SELECT seed_default_categories($1)', [ws]);

      // Categorias criadas pelo usuário, como na conta do PO, e as arquivadas pela Q-40.
      const add = async (type: string, root: string, children: string[] = [], archived = false) => {
        const [row] = (await runner.query(
          `INSERT INTO categories (workspace_id, type, name, color, icon, archived_at)
           VALUES ($1, $2, $3, 'amber', 'wallet', CASE WHEN $4 THEN now() END) RETURNING id`,
          [ws, type, root, archived],
        )) as { id: string }[];
        for (const name of children) {
          await runner.query(
            `INSERT INTO categories (workspace_id, parent_id, type, name, color, icon)
             VALUES ($1, $2, $3, $4, 'amber', 'wallet')`,
            [ws, row?.id, type, name],
          );
        }
      };
      const lent = [
        'Cartão de Crédito Emprestado',
        'Compras para Terceiros',
        'Contas Pagas para Terceiros',
        'Despesas Compartilhadas',
        'Dinheiro Emprestado',
      ];
      await add('expense', 'Cuidados Pessoais', [
        'Cabelo e Barbearia',
        'Higiene Pessoal',
        'Perfumes',
      ]);
      await add('expense', 'Presentes');
      await add('expense', 'Empréstimos a Terceiros', lent);
      await add('income', 'Empréstimos a Terceiros', lent);
      await add('income', 'Empréstimos', ['Cartão', 'Dinheiro Físico']);
      await add('expense', 'Compras', [], true);
      for (const name of ['Reembolsos', 'Rendimentos', 'Serviços', 'Vendas']) {
        await add('income', name, [], true);
      }
      await add('expense', 'Pets', ['Ração']);

      const list = async () =>
        (await runner.query(
          `SELECT c.id, c.type, concat_ws(' › ', p.name, c.name) AS path
             FROM categories c LEFT JOIN categories p ON p.id = c.parent_id
            WHERE c.workspace_id = $1 AND c.archived_at IS NULL`,
          [ws],
        )) as { id: string; type: string; path: string }[];
      const before = await list();
      // Um lançamento e um limite em cada categoria: nada pode sumir.
      await runner.query(
        `INSERT INTO transactions (workspace_id, type, description, amount_cents, category_id, account_id, date, due_date, status)
         SELECT workspace_id, type, id::text, 100, id, $2, '2027-01-01', '2027-01-01', 'pending'
           FROM categories WHERE workspace_id = $1`,
        [ws, account.id],
      );
      await runner.query(
        `INSERT INTO budgets (workspace_id, category_id, kind, month, amount_cents)
         SELECT workspace_id, id, CASE type WHEN 'expense' THEN 'expense_limit' ELSE 'income_goal' END, '2027-01-01', 100
           FROM categories WHERE workspace_id = $1`,
        [ws],
      );
      const totals = async () =>
        (await runner.query(
          `SELECT (SELECT SUM(amount_cents)::int FROM transactions WHERE workspace_id = $1) AS spent,
                  (SELECT SUM(amount_cents)::int FROM budgets WHERE workspace_id = $1) AS planned`,
          [ws],
        )) as { spent: number; planned: number }[];
      const totalsBefore = await totals();

      await migration.up(runner);

      expect(await totals()).toEqual(totalsBefore);
      const after = await list();
      const expected = (await runner.query(
        "SELECT type, concat_ws(' › ', parent_name, name) AS path FROM default_categories()",
      )) as { type: string; path: string }[];
      const keys = (items: { type: string; path: string }[]) =>
        items.map((item) => `${item.type}: ${item.path}`).sort();
      // Exatamente a lista do PO, mais o que o usuário criou fora do mapa.
      expect(keys(after)).toEqual(
        keys([
          ...expected,
          { type: 'expense', path: 'Pets' },
          { type: 'expense', path: 'Pets › Ração' },
        ]),
      );

      const moved = new Map(
        (
          (await runner.query(
            `SELECT t.description AS id, concat_ws(' › ', p.name, c.name) AS path
               FROM transactions t JOIN categories c ON c.id = t.category_id
               LEFT JOIN categories p ON p.id = c.parent_id WHERE t.workspace_id = $1`,
            [ws],
          )) as { id: string; path: string }[]
        ).map((item) => [item.id, item.path]),
      );
      const now = (path: string, type = 'expense') =>
        moved.get(before.find((item) => item.path === path && item.type === type)?.id ?? '');
      expect(now('Presentes')).toBe('Presentes e Doações › Outros Presentes');
      expect(now('Habitação')).toBe('Casa e Moradia');
      expect(now('Despesas Domésticas')).toBe('Casa e Moradia');
      expect(now('Despesas Domésticas › Energia')).toBe('Casa e Moradia › Energia');
      expect(now('Cuidados Pessoais › Cabelo e Barbearia')).toBe(
        'Beleza e Cuidados Pessoais › Cabelo',
      );
      expect(now('Cuidados Pessoais › Perfumes')).toBe('Beleza e Cuidados Pessoais › Perfumes');
      expect(now('Planos e Assinaturas Opcionais › Academia')).toBe('Bem-Estar › Academia');
      expect(now('Planos e Assinaturas Essenciais › Armazenamento em Nuvem')).toBe(
        'Planos e Assinaturas › Armazenamento em Nuvem',
      );
      expect(now('Veículos e Transporte › IPVA')).toBe('Taxas e Impostos › IPVA');
      expect(now('Necessidades Básicas')).toBe('Outros › Não Classificado');
      expect(now('Empréstimos a Terceiros › Dinheiro Emprestado')).toBe(
        'Empréstimos a Terceiros › Dinheiro Emprestado',
      );
      expect(now('Empréstimos a Terceiros › Dinheiro Emprestado', 'income')).toBe(
        'Empréstimos a Terceiros › Devolução de Dinheiro Emprestado',
      );

      // Aplicar de novo não muda nada.
      await migration.down(runner);
      await migration.up(runner);
      expect(keys(await list())).toEqual(keys(after));
    } finally {
      await runner.rollbackTransaction();
      await runner.release();
    }
  });

  it('Q-42: migration acrescenta só os planos essenciais e opcionais', async () => {
    const { user } = await setup();
    const runner = db.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      const migration = new EssentialAndOptionalPlans1799280000000();
      await migration.up(runner);
      const of = `workspace_id = (SELECT id FROM workspaces WHERE owner_user_id = $1)`;
      const list = async () =>
        (
          (await runner.query(
            `SELECT concat_ws(' › ', p.name, c.name) AS path
               FROM categories c LEFT JOIN categories p ON p.id = c.parent_id
              WHERE c.${of} ORDER BY 1`,
            [user.user.id],
          )) as { path: string }[]
        ).map((item) => item.path);
      // A lista daquela versão, antes da Q-43.
      for (const level of ['IS NOT NULL', 'IS NULL']) {
        await runner.query(`DELETE FROM categories c WHERE c.${of} AND c.parent_id ${level}`, [
          user.user.id,
        ]);
      }
      await runner.query(
        'SELECT seed_default_categories(id) FROM workspaces WHERE owner_user_id = $1',
        [user.user.id],
      );
      const complete = await list();
      // Conta anterior, em que o usuário já tinha excluído uma categoria da lista.
      for (const level of ['IS NOT NULL', 'IS NULL']) {
        await runner.query(
          `DELETE FROM categories c WHERE c.${of} AND c.parent_id ${level}
              AND (c.name LIKE 'Planos e Assinaturas %' OR c.name = 'Date' OR c.parent_id IN (
                SELECT id FROM categories WHERE name LIKE 'Planos e Assinaturas %' OR name = 'Date'))`,
          [user.user.id],
        );
      }
      const before = await list();
      await migration.up(runner);
      await migration.up(runner);
      const after = await list();
      expect(after).toEqual(complete.filter((path) => !path.startsWith('Date')));
      expect(after.length - before.length).toBe(21);
      expect(after).toContain('Planos e Assinaturas Essenciais › Telefonia Móvel');
      expect(after).toContain('Planos e Assinaturas Opcionais › Inteligência Artificial');
      expect(after).toContain('Planos e Assinaturas › Streaming');
    } finally {
      await runner.rollbackTransaction();
      await runner.release();
    }
  });

  it('Q-41: migration junta Transporte e Veículos com lançamentos, limites e subcategorias', async () => {
    const { user, api, createAccount, createTransaction } = await setup();
    const account = await createAccount('Conta', 100_000);
    const [membership] = (await db.query('SELECT id FROM workspaces WHERE owner_user_id = $1', [
      user.user.id,
    ])) as { id: string }[];
    const ws = membership?.id ?? '';
    const migration = new VehiclesAndTransport1799193600000();
    const run = async (work: (runner: QueryRunner) => Promise<unknown>) => {
      const runner = db.createQueryRunner();
      await runner.connect();
      try {
        await runner.startTransaction();
        await work(runner);
        await runner.commitTransaction();
      } catch (error) {
        await runner.rollbackTransaction();
        throw error;
      } finally {
        await runner.release();
      }
    };
    const tree = async () =>
      ((await api.get('/api/v1/categories').expect(200)).body as Category[]).filter(
        (item) => item.type === 'expense',
      );
    const root = async (name: string) => {
      const found = (await tree()).find((item) => item.name === name);
      if (!found) throw new Error(`${name} ausente`);
      return found;
    };
    const child = (parent: Category, name: string) =>
      parent.children.find((item) => item.name === name)?.id ?? '';

    try {
      // Estado da versão anterior: as duas categorias separadas.
      await run(async (runner) => {
        await migration.down(runner);
        await runner.query(
          'DELETE FROM categories WHERE workspace_id = $1 AND parent_id IS NOT NULL',
          [ws],
        );
        await runner.query('DELETE FROM categories WHERE workspace_id = $1', [ws]);
        await runner.query('SELECT seed_default_categories($1)', [ws]);
      });
      const transport = await root('Transporte');
      const vehicles = await root('Veículos');
      const spend = async (categoryId: string, amountCents: number) =>
        (
          await createTransaction({
            amountCents,
            categoryId,
            accountId: account.id,
            settledOn: today(),
          }).expect(201)
        ).body as TransactionDetail;
      const fuelA = await spend(child(transport, 'Combustível'), 1000);
      const fuelB = await spend(child(vehicles, 'Combustível'), 2000);
      const direct = await spend(vehicles.id, 4000);
      const wash = await spend(child(vehicles, 'Lavagem'), 8000);
      const month = today().slice(0, 7);
      for (const [categoryId, amountCents] of [
        [transport.id, 30_000],
        [vehicles.id, 50_000],
        [child(vehicles, 'Combustível'), 20_000],
      ] as const) {
        await api.post('/api/v1/budgets').send({ categoryId, month, amountCents }).expect(201);
      }

      await run((runner) => migration.up(runner));

      const names = (await tree()).map((item) => item.name);
      expect(names).not.toContain('Transporte');
      expect(names).not.toContain('Veículos');
      const merged = await root('Veículos e Transporte');
      expect(merged.id).toBe(transport.id);
      expect(merged.children).toHaveLength(13);
      expect(new Set(merged.children.map((item) => item.color))).toEqual(new Set(['sky']));
      const categoryOf = async (item: TransactionDetail) =>
        ((await api.get(`/api/v1/transactions/${item.id}`).expect(200)).body as TransactionDetail)
          .category;
      const fuel = child(merged, 'Combustível');
      expect((await categoryOf(fuelA)).id).toBe(fuel);
      expect((await categoryOf(fuelB)).id).toBe(fuel);
      expect((await categoryOf(direct)).id).toBe(merged.id);
      expect((await categoryOf(wash)).parentName).toBe('Veículos e Transporte');
      const budgets = (await db.query(
        'SELECT category_id, amount_cents::int AS cents FROM budgets WHERE workspace_id = $1 ORDER BY cents',
        [ws],
      )) as { category_id: string; cents: number }[];
      expect(budgets).toEqual([
        { category_id: fuel, cents: 20_000 },
        { category_id: merged.id, cents: 80_000 },
      ]);
      const history = (await api.get(`/api/v1/categories/${fuel}/history`).expect(200))
        .body as HistoryEvent[];
      expect(history[0]?.summary).toBe('1 lançamento(s) reclassificado(s).');
      expect(await ledgerBalance(account.id)).toBe(85_000);

      // Aplicar de novo não muda nada.
      await run((runner) => migration.up(runner));
      expect((await root('Veículos e Transporte')).children).toHaveLength(13);
    } finally {
      await run((runner) => migration.up(runner));
      // A função de categorias padrão volta à versão mais recente para os outros testes.
      await run((runner) => new EssentialAndOptionalPlans1799280000000().up(runner));
      await run((runner) => new FinalCategories1799366400000().up(runner));
    }
  });

  describe('contas e ajustes (LR002, CT005)', () => {
    it('saldo inicial pode ser negativo e é imutável; ajuste preserva histórico', async () => {
      const { api, createAccount } = await setup();
      const account = await createAccount('Conta', -5000);
      expect(account.balanceCents).toBe(-5000);

      // Saldo inicial não é editável: campos extras são ignorados pelo esquema.
      const updated = (
        await api
          .patch(`/api/v1/accounts/${account.id}`)
          .send({
            name: 'Conta principal',
            type: 'checking',
            color: 'teal',
            icon: 'landmark',
            initialBalanceCents: 0,
            version: account.version,
          })
          .expect(200)
      ).body as Account;
      expect(updated).toMatchObject({ name: 'Conta principal', initialBalanceCents: -5000 });

      await api
        .post(`/api/v1/accounts/${account.id}/adjustments`)
        .send({ amountCents: 7500, date: today(), reason: 'Conferência com o banco' })
        .expect(201);
      const statement = (await api.get(`/api/v1/accounts/${account.id}/statement`).expect(200))
        .body as Statement;
      expect(statement.account.initialBalanceCents).toBe(-5000);
      expect(statement.closingBalanceCents).toBe(2500);
      expect(statement.items[0]).toMatchObject({
        kind: 'adjustment',
        amountCents: 7500,
        balanceAfterCents: 2500,
      });
      const history = (await api.get(`/api/v1/accounts/${account.id}/history`).expect(200))
        .body as HistoryEvent[];
      expect(history.map((event) => event.action)).toEqual(['adjusted', 'updated', 'created']);
    });

    it('versão desatualizada gera conflito (lock otimista)', async () => {
      const { api, createAccount } = await setup();
      const account = await createAccount('Conta');
      const body = {
        name: 'A',
        type: 'checking',
        color: 'blue',
        icon: 'landmark',
        version: account.version,
      };
      await api.patch(`/api/v1/accounts/${account.id}`).send(body).expect(200);
      const stale = await api
        .patch(`/api/v1/accounts/${account.id}`)
        .send({ ...body, name: 'B' })
        .expect(409);
      expect(errorCode(stale)).toBe('VERSION_CONFLICT');
    });

    it('nome ativo é único; exclusão só sem movimentações; arquivada entra no total', async () => {
      const { api, createAccount } = await setup();
      const account = await createAccount('Carteira', 1000);
      const duplicate = await api
        .post('/api/v1/accounts')
        .send({
          name: 'carteira',
          type: 'wallet',
          initialBalanceCents: 0,
          initialBalanceDate: START,
          color: 'blue',
          icon: 'wallet',
        })
        .expect(409);
      expect(errorCode(duplicate)).toBe('NAME_IN_USE');

      await api
        .post(`/api/v1/accounts/${account.id}/adjustments`)
        .send({ amountCents: -200, date: today(), reason: 'Troco' })
        .expect(201);
      const blocked = await api.delete(`/api/v1/accounts/${account.id}`).expect(409);
      expect(errorCode(blocked)).toBe('ACCOUNT_HAS_MOVEMENTS');

      await api.post(`/api/v1/accounts/${account.id}/archive`).expect(200);
      const list = (await api.get('/api/v1/accounts').expect(200)).body as AccountList;
      expect(list.totalBalanceCents).toBe(800);

      const empty = await createAccount('Vazia');
      await api.delete(`/api/v1/accounts/${empty.id}`).expect(204);
    });

    it('conta arquivada não recebe novos lançamentos', async () => {
      const { api, find, createAccount, createTransaction } = await setup();
      const account = await createAccount('Antiga');
      await api.post(`/api/v1/accounts/${account.id}/archive`).expect(200);
      const response = await createTransaction({
        amountCents: 100,
        categoryId: find('expense', 'Lazer').id,
        accountId: account.id,
      }).expect(422);
      expect(errorCode(response)).toBe('ACCOUNT_ARCHIVED');
    });
  });

  describe('receitas e despesas (LR004, CT007)', () => {
    it('pagamento parcial altera o saldo só pelo valor pago; o restante fica pendente', async () => {
      const { api, find, createAccount, balance, createTransaction } = await setup();
      const account = await createAccount('Conta', 100_000);
      const created = (
        await createTransaction({
          description: 'Aluguel',
          amountCents: 150_000,
          categoryId: find('expense', 'Aluguel').id,
          accountId: account.id,
          dueDate: addDays(today(), 5),
        }).expect(201)
      ).body as TransactionDetail;
      expect(created).toMatchObject({
        status: 'pending',
        settledCents: 0,
        remainingCents: 150_000,
      });
      expect(await balance(account.id)).toBe(100_000); // pendente não altera saldo (RF031)

      const partial = (
        await api
          .post(`/api/v1/transactions/${created.id}/settlements`)
          .send({ amountCents: 40_000, settledOn: today() })
          .expect(201)
      ).body as TransactionDetail;
      expect(partial).toMatchObject({
        status: 'pending',
        settledCents: 40_000,
        remainingCents: 110_000,
      });
      expect(await balance(account.id)).toBe(60_000);

      const tooMuch = await api
        .post(`/api/v1/transactions/${created.id}/settlements`)
        .send({ amountCents: 110_001, settledOn: today() })
        .expect(422);
      expect(errorCode(tooMuch)).toBe('AMOUNT_EXCEEDS_REMAINING');

      const paid = (
        await api
          .post(`/api/v1/transactions/${created.id}/settlements`)
          .send({ amountCents: 110_000, settledOn: today() })
          .expect(201)
      ).body as TransactionDetail;
      expect(paid).toMatchObject({ status: 'paid', remainingCents: 0 });
      expect(await balance(account.id)).toBe(-50_000);
      expect(await ledgerBalance(account.id)).toBe(-50_000);
    });

    it('Q-14: data de pagamento até hoje e não anterior ao saldo inicial', async () => {
      const { api, find, createAccount, createTransaction } = await setup();
      const account = await createAccount('Conta', 0, today());
      const created = (
        await createTransaction({
          amountCents: 1000,
          categoryId: find('expense', 'Lazer').id,
          accountId: account.id,
        }).expect(201)
      ).body as TransactionDetail;
      const future = await api
        .post(`/api/v1/transactions/${created.id}/settlements`)
        .send({ amountCents: 1000, settledOn: addDays(today(), 1) })
        .expect(422);
      expect(errorCode(future)).toBe('DATE_IN_FUTURE');
      const before = await api
        .post(`/api/v1/transactions/${created.id}/settlements`)
        .send({ amountCents: 1000, settledOn: addDays(today(), -1) })
        .expect(422);
      expect(errorCode(before)).toBe('DATE_BEFORE_INITIAL_BALANCE');
    });

    it('Q-13: estornar um pagamento volta a pendente; cancelar estorna todos', async () => {
      const { api, find, createAccount, balance, createTransaction } = await setup();
      const account = await createAccount('Conta', 10_000);
      const income = (
        await createTransaction({
          type: 'income',
          description: 'Freela',
          amountCents: 5000,
          categoryId: find('income', 'Freelancer').id,
          accountId: account.id,
          settledOn: today(),
        }).expect(201)
      ).body as TransactionDetail;
      expect(income.status).toBe('received');
      const created = (await api.get(`/api/v1/transactions/${income.id}/history`).expect(200))
        .body as HistoryEvent[];
      // Eventos da mesma operação ficam na ordem em que ocorreram.
      expect(created.map((event) => event.action)).toEqual(['settled', 'created']);
      expect(await balance(account.id)).toBe(15_000);

      const settlementId = income.settlements[0]?.id;
      const reversed = (
        await api
          .post(`/api/v1/transactions/${income.id}/settlements/${settlementId}/reverse`)
          .expect(200)
      ).body as TransactionDetail;
      expect(reversed).toMatchObject({ status: 'pending', settledCents: 0 });
      expect(reversed.settlements[0]?.reversedAt).not.toBeNull();
      expect(await balance(account.id)).toBe(10_000);

      await api
        .post(`/api/v1/transactions/${income.id}/settlements`)
        .send({ amountCents: 2000, settledOn: today() })
        .expect(201);
      await api
        .post(`/api/v1/transactions/${income.id}/settlements`)
        .send({ amountCents: 1000, settledOn: today() })
        .expect(201);
      expect(await balance(account.id)).toBe(13_000);
      const canceled = (await api.post(`/api/v1/transactions/${income.id}/cancel`).expect(200))
        .body as TransactionDetail;
      expect(canceled.status).toBe('canceled');
      expect(await balance(account.id)).toBe(10_000);
      expect(await ledgerBalance(account.id)).toBe(10_000);

      // Ledger só cresce: estornos são entradas compensatórias.
      expect(
        await count(app, 'SELECT COUNT(*)::int AS n FROM account_entries WHERE account_id = $1', [
          account.id,
        ]),
      ).toBe(6);
      await expect(
        db.query('UPDATE account_entries SET amount_cents = 1 WHERE account_id = $1', [account.id]),
      ).rejects.toThrow(/append-only/);
    });

    it('Q-15: edição recalcula pelo ledger (troca de conta, aumento e redução de valor)', async () => {
      const { api, find, createAccount, balance, createTransaction } = await setup();
      const a = await createAccount('Conta A', 10_000);
      const b = await createAccount('Conta B', 10_000);
      const tx = (
        await createTransaction({
          amountCents: 3000,
          categoryId: find('expense', 'Supermercado').id,
          accountId: a.id,
          settledOn: today(),
        }).expect(201)
      ).body as TransactionDetail;
      expect(await balance(a.id)).toBe(7000);

      const body = {
        description: tx.description,
        amountCents: 3000,
        categoryId: tx.category.id,
        accountId: b.id,
        date: tx.date,
        dueDate: tx.dueDate,
        version: tx.version,
      };
      const moved = (await api.put(`/api/v1/transactions/${tx.id}`).send(body).expect(200))
        .body as TransactionDetail;
      expect(await balance(a.id)).toBe(10_000);
      expect(await balance(b.id)).toBe(7000);
      expect(moved.status).toBe('paid');

      const raised = (
        await api
          .put(`/api/v1/transactions/${tx.id}`)
          .send({ ...body, amountCents: 4000, version: moved.version })
          .expect(200)
      ).body as TransactionDetail;
      expect(raised).toMatchObject({ status: 'pending', settledCents: 3000, remainingCents: 1000 });
      expect(await balance(b.id)).toBe(7000);

      const lowered = await api
        .put(`/api/v1/transactions/${tx.id}`)
        .send({ ...body, amountCents: 2000, version: raised.version })
        .expect(422);
      expect(errorCode(lowered)).toBe('AMOUNT_BELOW_SETTLED');

      const history = (await api.get(`/api/v1/transactions/${tx.id}/history`).expect(200))
        .body as HistoryEvent[];
      expect(history.map((event) => event.action)).toContain('settlements_moved');
      expect(history[0]?.summary).toContain('valor');
    });

    it('RNF004: pagamentos simultâneos do mesmo restante não ultrapassam o valor', async () => {
      const { api, find, createAccount, balance, createTransaction } = await setup();
      const account = await createAccount('Conta', 10_000);
      const tx = (
        await createTransaction({
          amountCents: 1000,
          categoryId: find('expense', 'Lazer').id,
          accountId: account.id,
        }).expect(201)
      ).body as TransactionDetail;
      const pay = () =>
        api
          .post(`/api/v1/transactions/${tx.id}/settlements`)
          .send({ amountCents: 1000, settledOn: today() })
          .then((response) => response.status);
      const statuses = await Promise.all([pay(), pay(), pay()]);
      expect(statuses.sort()).toEqual([201, 409, 409]);
      expect(await balance(account.id)).toBe(9000);
      expect(await ledgerBalance(account.id)).toBe(9000);
    });

    it('exclui só pendente sem pagamentos (RF034)', async () => {
      const { api, find, createAccount, createTransaction } = await setup();
      const account = await createAccount('Conta');
      const category = find('expense', 'Lazer').id;
      const pending = (
        await createTransaction({
          amountCents: 100,
          categoryId: category,
          accountId: account.id,
        }).expect(201)
      ).body as TransactionDetail;
      await api.delete(`/api/v1/transactions/${pending.id}`).expect(204);
      const paid = (
        await createTransaction({
          amountCents: 100,
          categoryId: category,
          accountId: account.id,
          settledOn: today(),
        }).expect(201)
      ).body as TransactionDetail;
      await api.delete(`/api/v1/transactions/${paid.id}`).expect(409);
    });

    it('lista com filtros, pesquisa, atraso, ordenação e paginação (RF036–RF038)', async () => {
      const { api, find, createAccount, createTransaction } = await setup();
      const account = await createAccount('Conta');
      const food = find('expense', 'Alimentação').id;
      const market = find('expense', 'Supermercado').id;
      await createTransaction({
        description: 'Feira 50%',
        amountCents: 5000,
        categoryId: market,
        accountId: account.id,
        dueDate: addDays(today(), -3),
      }).expect(201);
      await createTransaction({
        description: 'Padaria',
        amountCents: 800,
        categoryId: food,
        accountId: account.id,
        notes: 'pão de queijo',
      }).expect(201);
      await createTransaction({
        type: 'income',
        description: 'Salário',
        amountCents: 900_000,
        categoryId: find('income', 'Salário').id,
        accountId: account.id,
        settledOn: today(),
      }).expect(201);

      const list = async (query: string) =>
        (await api.get(`/api/v1/transactions?${query}`).expect(200)).body as TransactionList;

      expect((await list('categoryId=' + food)).total).toBe(2); // inclui subcategorias
      expect((await list('status=overdue')).items.map((item) => item.description)).toEqual([
        'Feira 50%',
      ]);
      expect((await list('q=queijo')).items.map((item) => item.description)).toEqual(['Padaria']);
      expect((await list('q=50%25')).total).toBe(1); // curinga escapado
      expect((await list('type=income')).total).toBe(1);
      expect((await list('minCents=1000&maxCents=10000')).total).toBe(1);
      const sorted = await list('sort=amount&order=asc&pageSize=2&page=1');
      expect(sorted).toMatchObject({ total: 3, pageSize: 2 });
      expect(sorted.items.map((item) => item.amountCents)).toEqual([800, 5000]);
      await api.get('/api/v1/transactions?minCents=10&maxCents=1').expect(400);
    });
  });

  describe('transferências (LR005, CT001, CT002, CT008)', () => {
    it('débito e crédito juntos; não é receita nem despesa; tarifa é despesa separada', async () => {
      const { api, createAccount, balance } = await setup();
      const from = await createAccount('Origem', 50_000);
      const to = await createAccount('Destino', 0);
      const transfer = (
        await api
          .post('/api/v1/transfers')
          .send({
            fromAccountId: from.id,
            toAccountId: to.id,
            amountCents: 20_000,
            date: today(),
            feeCents: 350,
          })
          .expect(201)
      ).body as Transfer;
      expect(transfer).toMatchObject({
        status: 'completed',
        description: 'Transferência para Destino',
      });
      expect(transfer.fee).toMatchObject({
        amountCents: 350,
        category: { name: 'Tarifas Bancárias' },
      });
      expect(await balance(from.id)).toBe(50_000 - 20_000 - 350);
      expect(await balance(to.id)).toBe(20_000);

      // CT001: transferência não vira receita/despesa; só a tarifa aparece como despesa.
      const transactions = (await api.get('/api/v1/transactions').expect(200))
        .body as TransactionList;
      expect(transactions.items).toHaveLength(1);
      expect(transactions.items[0]).toMatchObject({
        type: 'expense',
        amountCents: 350,
        status: 'paid',
        transferId: transfer.id,
      });
      const fee = transactions.items[0];
      await api.post(`/api/v1/transactions/${fee?.id}/cancel`).expect(422);

      const statement = (await api.get(`/api/v1/accounts/${to.id}/statement`).expect(200))
        .body as Statement;
      expect(statement.items[0]).toMatchObject({
        kind: 'transfer',
        amountCents: 20_000,
        counterpartAccount: { id: from.id },
      });
    });

    it('CT002: falha no meio da operação reverte tudo', async () => {
      const { api, createAccount, find, balance } = await setup();
      const from = await createAccount('Origem', 10_000);
      const to = await createAccount('Destino', 0);
      // Tarifa com categoria de receita falha depois de a transferência ter sido lançada.
      await api
        .post('/api/v1/transfers')
        .send({
          fromAccountId: from.id,
          toAccountId: to.id,
          amountCents: 1000,
          date: today(),
          feeCents: 100,
          feeCategoryId: find('income', 'Salário').id,
        })
        .expect(422);
      expect(
        await count(app, 'SELECT COUNT(*)::int AS n FROM transfers WHERE from_account_id = $1', [
          from.id,
        ]),
      ).toBe(0);
      expect(
        await count(
          app,
          'SELECT COUNT(*)::int AS n FROM account_entries WHERE account_id IN ($1, $2)',
          [from.id, to.id],
        ),
      ).toBe(0);
      expect(await balance(from.id)).toBe(10_000);
      expect(await balance(to.id)).toBe(0);
    });

    it('agendada não altera saldo até a confirmação manual; pode ser excluída', async () => {
      const { api, createAccount, balance } = await setup();
      const from = await createAccount('Origem', 10_000);
      const to = await createAccount('Destino', 0);
      const scheduled = (
        await api
          .post('/api/v1/transfers')
          .send({
            fromAccountId: from.id,
            toAccountId: to.id,
            amountCents: 3000,
            date: addDays(today(), 10),
            feeCents: 100,
          })
          .expect(201)
      ).body as Transfer;
      expect(scheduled.status).toBe('scheduled');
      expect(await balance(from.id)).toBe(10_000);

      const future = await api
        .post(`/api/v1/transfers/${scheduled.id}/confirm`)
        .send({ date: addDays(today(), 1) })
        .expect(422);
      expect(errorCode(future)).toBe('DATE_IN_FUTURE');
      const confirmed = (
        await api
          .post(`/api/v1/transfers/${scheduled.id}/confirm`)
          .send({ date: today() })
          .expect(200)
      ).body as Transfer;
      expect(confirmed).toMatchObject({ status: 'completed', date: today() });
      expect(await balance(from.id)).toBe(6900);
      expect(await balance(to.id)).toBe(3000);
      await api.delete(`/api/v1/transfers/${scheduled.id}`).expect(409);

      const other = (
        await api
          .post('/api/v1/transfers')
          .send({
            fromAccountId: from.id,
            toAccountId: to.id,
            amountCents: 1,
            date: addDays(today(), 3),
            feeCents: 50,
          })
          .expect(201)
      ).body as Transfer;
      await api.delete(`/api/v1/transfers/${other.id}`).expect(204);
      expect(
        await count(app, 'SELECT COUNT(*)::int AS n FROM transactions WHERE transfer_id = $1', [
          other.id,
        ]),
      ).toBe(0);
    });

    it('edição recalcula os dois saldos; estorno desfaz transferência e tarifa', async () => {
      const { api, createAccount, balance } = await setup();
      const a = await createAccount('A', 10_000);
      const b = await createAccount('B', 0);
      const c = await createAccount('C', 0);
      const transfer = (
        await api
          .post('/api/v1/transfers')
          .send({
            fromAccountId: a.id,
            toAccountId: b.id,
            amountCents: 2000,
            date: today(),
            feeCents: 100,
          })
          .expect(201)
      ).body as Transfer;
      const edited = (
        await api
          .put(`/api/v1/transfers/${transfer.id}`)
          .send({
            fromAccountId: a.id,
            toAccountId: c.id,
            amountCents: 2500,
            date: today(),
            feeCents: 200,
            version: transfer.version,
          })
          .expect(200)
      ).body as Transfer;
      expect(edited.fee?.amountCents).toBe(200);
      expect(await balance(a.id)).toBe(10_000 - 2500 - 200);
      expect(await balance(b.id)).toBe(0);
      expect(await balance(c.id)).toBe(2500);

      const reversed = (await api.post(`/api/v1/transfers/${transfer.id}/reverse`).expect(200))
        .body as Transfer;
      expect(reversed.status).toBe('reversed');
      for (const account of [a, b, c]) {
        expect(await balance(account.id)).toBe(account.initialBalanceCents);
        expect(await ledgerBalance(account.id)).toBe(account.initialBalanceCents);
      }
      const history = (await api.get(`/api/v1/transfers/${transfer.id}/history`).expect(200))
        .body as HistoryEvent[];
      expect(history.map((event) => event.action)).toEqual(['reversed', 'updated', 'created']);
    });

    it('rejeita contas iguais e contas arquivadas', async () => {
      const { api, createAccount } = await setup();
      const a = await createAccount('A', 1000);
      const b = await createAccount('B', 0);
      await api
        .post('/api/v1/transfers')
        .send({ fromAccountId: a.id, toAccountId: a.id, amountCents: 1, date: today() })
        .expect(400);
      await api.post(`/api/v1/accounts/${b.id}/archive`).expect(200);
      const archived = await api
        .post('/api/v1/transfers')
        .send({ fromAccountId: a.id, toAccountId: b.id, amountCents: 1, date: today() })
        .expect(422);
      expect(errorCode(archived)).toBe('ACCOUNT_ARCHIVED');
    });
  });

  describe('isolamento entre usuários (RNF002, CT003)', () => {
    it('recursos de outro usuário respondem 404 em todos os endpoints financeiros', async () => {
      const owner = await setup();
      const intruder = await setup();
      const account = await owner.createAccount('Privada', 1000);
      const other = await owner.createAccount('Outra', 0);
      const category = owner.find('expense', 'Lazer');
      const tx = (
        await owner
          .createTransaction({
            amountCents: 100,
            categoryId: category.id,
            accountId: account.id,
            settledOn: today(),
          })
          .expect(201)
      ).body as TransactionDetail;
      const transfer = (
        await owner.api
          .post('/api/v1/transfers')
          .send({
            fromAccountId: account.id,
            toAccountId: other.id,
            amountCents: 10,
            date: today(),
          })
          .expect(201)
      ).body as Transfer;
      const api = intruder.api;
      const mine = await intruder.createAccount('Minha', 0);

      const attempts: { label: string; request: PromiseLike<{ status: number }> }[] = [
        {
          label: 'GET /api/v1/accounts/:id',
          request: api.get(`/api/v1/accounts/${account.id}`),
        },
        {
          label: 'PATCH /api/v1/accounts/:id',
          request: api
            .patch(`/api/v1/accounts/${account.id}`)
            .send({ name: 'x', type: 'checking', color: 'blue', icon: 'wallet', version: 1 }),
        },
        {
          label: 'POST /api/v1/accounts/:id/archive',
          request: api.post(`/api/v1/accounts/${account.id}/archive`),
        },
        {
          label: 'DELETE /api/v1/accounts/:id',
          request: api.delete(`/api/v1/accounts/${account.id}`),
        },
        {
          label: 'POST /api/v1/accounts/:id/adjustments',
          request: api
            .post(`/api/v1/accounts/${account.id}/adjustments`)
            .send({ amountCents: 1, date: today(), reason: 'x' }),
        },
        {
          label: 'GET /api/v1/accounts/:id/statement',
          request: api.get(`/api/v1/accounts/${account.id}/statement`),
        },
        {
          label: 'GET /api/v1/accounts/:id/history',
          request: api.get(`/api/v1/accounts/${account.id}/history`),
        },
        {
          label: 'GET /api/v1/categories/:id',
          request: api.get(`/api/v1/categories/${category.id}`),
        },
        {
          label: 'PUT /api/v1/categories/:id',
          request: api
            .put(`/api/v1/categories/${category.id}`)
            .send({ name: 'x', type: 'expense', color: 'blue', icon: 'gift', version: 1 }),
        },
        {
          label: 'POST /api/v1/categories/:id/archive',
          request: api.post(`/api/v1/categories/${category.id}/archive`),
        },
        {
          label: 'DELETE /api/v1/categories/:id',
          request: api.delete(`/api/v1/categories/${category.id}`),
        },
        {
          label: 'GET /api/v1/categories/:id/history',
          request: api.get(`/api/v1/categories/${category.id}/history`),
        },
        {
          label: 'GET /api/v1/transactions/:id',
          request: api.get(`/api/v1/transactions/${tx.id}`),
        },
        {
          label: 'PUT /api/v1/transactions/:id',
          request: api.put(`/api/v1/transactions/${tx.id}`).send({
            description: 'x',
            amountCents: 1,
            categoryId: category.id,
            accountId: account.id,
            date: today(),
            dueDate: today(),
            version: 1,
          }),
        },
        {
          label: 'POST /api/v1/transactions/:id/settlements',
          request: api
            .post(`/api/v1/transactions/${tx.id}/settlements`)
            .send({ amountCents: 1, settledOn: today() }),
        },
        {
          label: 'POST /api/v1/transactions/:id/settlements/:id/reverse',
          request: api.post(
            `/api/v1/transactions/${tx.id}/settlements/${tx.settlements[0]?.id}/reverse`,
          ),
        },
        {
          label: 'POST /api/v1/transactions/:id/cancel',
          request: api.post(`/api/v1/transactions/${tx.id}/cancel`),
        },
        {
          label: 'DELETE /api/v1/transactions/:id',
          request: api.delete(`/api/v1/transactions/${tx.id}`),
        },
        {
          label: 'GET /api/v1/transactions/:id/history',
          request: api.get(`/api/v1/transactions/${tx.id}/history`),
        },
        {
          label: 'GET /api/v1/transfers/:id',
          request: api.get(`/api/v1/transfers/${transfer.id}`),
        },
        {
          label: 'PUT /api/v1/transfers/:id',
          request: api.put(`/api/v1/transfers/${transfer.id}`).send({
            fromAccountId: account.id,
            toAccountId: other.id,
            amountCents: 1,
            date: today(),
            version: 1,
          }),
        },
        {
          label: 'POST /api/v1/transfers/:id/confirm',
          request: api.post(`/api/v1/transfers/${transfer.id}/confirm`).send({ date: today() }),
        },
        {
          label: 'POST /api/v1/transfers/:id/reverse',
          request: api.post(`/api/v1/transfers/${transfer.id}/reverse`),
        },
        {
          label: 'DELETE /api/v1/transfers/:id',
          request: api.delete(`/api/v1/transfers/${transfer.id}`),
        },
        {
          label: 'GET /api/v1/transfers/:id/history',
          request: api.get(`/api/v1/transfers/${transfer.id}/history`),
        },
        {
          label: 'POST /api/v1/transactions',
          request: intruder.createTransaction({
            amountCents: 1,
            categoryId: category.id,
            accountId: mine.id,
          }),
        },
        {
          label: 'POST /api/v1/transactions',
          request: intruder.createTransaction({
            amountCents: 1,
            categoryId: intruder.find('expense', 'Lazer').id,
            accountId: account.id,
          }),
        },
        {
          label: 'POST /api/v1/transfers',
          request: api.post('/api/v1/transfers').send({
            fromAccountId: mine.id,
            toAccountId: account.id,
            amountCents: 1,
            date: today(),
          }),
        },
        {
          label: 'GET /api/v1/accounts/nao-e-uuid',
          request: api.get('/api/v1/accounts/nao-e-uuid'),
        },
      ];
      for (const attempt of attempts) {
        const response = await attempt.request;
        expect(response.status, attempt.label).toBe(404);
      }

      const accounts = (await api.get('/api/v1/accounts').expect(200)).body as AccountList;
      const transactions = (await api.get('/api/v1/transactions').expect(200))
        .body as TransactionList;
      expect(accounts.items.map((item) => item.id)).toEqual([mine.id]);
      expect(transactions.total).toBe(0);
      expect(await owner.balance(account.id)).toBe(1000 - 100 - 10);
    });
  });
});
