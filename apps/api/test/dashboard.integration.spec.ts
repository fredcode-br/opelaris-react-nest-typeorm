import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  type Account,
  addDays,
  type AuthResponse,
  type Card,
  type Category,
  type CategoryFact,
  type DashboardSummary,
  DEFAULT_TIMEZONE,
  type Evolution,
  type Forecast,
  monthBounds,
  parseYearMonth,
  shiftYearMonth,
  todayInTimezone,
  type Upcoming,
  yearMonthKey,
} from '@opelaris/shared';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  authed,
  count,
  errorCode,
  refresh,
  refreshCookieFrom,
  registerUser,
} from './support/auth-helpers.js';
import { createTestApp } from './support/create-test-app.js';

const today = () => todayInTimezone(DEFAULT_TIMEZONE);
const thisMonth = () => today().slice(0, 7);
const previousMonth = () => {
  const parsed = parseYearMonth(thisMonth());
  if (!parsed) throw new Error('mês inválido');
  return yearMonthKey(shiftYearMonth(parsed, -1));
};

describe('Dashboard, previsão, vencimentos e demonstração (integração com PostgreSQL)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  async function setup() {
    const user = await registerUser(app);
    const api = authed(app, user.accessToken);
    const categories = (await api.get('/api/v1/categories').expect(200)).body as Category[];
    const find = (name: string) => {
      for (const root of categories) {
        if (root.name === name) return root;
        const child = root.children.find((item) => item.name === name);
        if (child) return child;
      }
      throw new Error(`Categoria ${name} ausente`);
    };
    const account = async (name: string, initialBalanceCents: number, type = 'checking') =>
      (
        await api
          .post('/api/v1/accounts')
          .send({
            name,
            type,
            initialBalanceCents,
            initialBalanceDate: monthBounds(previousMonth()).from,
            color: 'blue',
            icon: 'landmark',
          })
          .expect(201)
      ).body as Account;
    const entry = async (
      type: 'expense' | 'income',
      category: string,
      amountCents: number,
      accountId: string,
      dates: { due: string; settledOn?: string | null },
    ) => {
      await api
        .post('/api/v1/transactions')
        .send({
          type,
          description: `${category} ${amountCents}`,
          amountCents,
          categoryId: find(category).id,
          accountId,
          date: dates.settledOn ?? (dates.due < today() ? dates.due : today()),
          dueDate: dates.due,
          settledOn: dates.settledOn ?? null,
        })
        .expect(201);
    };
    const transfer = async (from: string, to: string, amountCents: number, date: string) => {
      await api
        .post('/api/v1/transfers')
        .send({ fromAccountId: from, toAccountId: to, amountCents, date, description: 'Reserva' })
        .expect(201);
    };
    const summary = async (query: Record<string, string> = {}) =>
      (
        await api
          .get('/api/v1/dashboard/summary')
          .query({ month: thisMonth(), ...query })
          .expect(200)
      ).body as DashboardSummary;
    const forecast = async (query: Record<string, string> = {}) =>
      (await api.get('/api/v1/dashboard/forecast').query(query).expect(200)).body as Forecast;
    return { user, api, find, account, entry, transfer, summary, forecast };
  }

  describe('indicadores do mês (RF050–RF060, CT009)', () => {
    it('CT009: transferência entre contas não altera receitas, despesas, resultado nem saldo total', async () => {
      const { account, entry, transfer, summary, api } = await setup();
      const checking = await account('Corrente', 100_000);
      const savings = await account('Poupança', 50_000, 'savings');
      const monthEnd = monthBounds(thisMonth()).to;
      await entry('income', 'Salário', 500_000, checking.id, { due: today(), settledOn: today() });
      await entry('expense', 'Supermercado', 120_000, checking.id, {
        due: today(),
        settledOn: today(),
      });
      await entry('expense', 'Internet', 10_000, checking.id, { due: monthEnd });
      const before = await summary();
      await transfer(checking.id, savings.id, 70_000, today());
      const after = await summary();

      expect(before.balanceCents).toBe(530_000);
      expect(after.balanceCents).toBe(530_000);
      expect(after.income).toEqual(before.income);
      expect(after.expense).toEqual(before.expense);
      expect(after.result).toEqual(before.result);
      // Realizado e previsto sempre separados (RF059).
      expect(after.income).toMatchObject({ realizedCents: 500_000, forecastCents: 0 });
      expect(after.expense).toMatchObject({ realizedCents: 120_000, forecastCents: 10_000 });
      expect(after.result).toEqual({ realizedCents: 380_000, projectedCents: 370_000 });
      expect(after.payables).toEqual({ count: 1, remainingCents: 10_000, overdueCount: 0 });
      // A transferência aparece nas movimentações recentes, mas não nos resultados.
      expect(after.recent.some((item) => item.kind === 'transfer')).toBe(true);

      // Filtro por conta: a transferência passa a contar no saldo da conta.
      const onlySavings = await summary({ accountId: savings.id });
      expect(onlySavings.balanceCents).toBe(120_000);
      expect(onlySavings.income.realizedCents).toBe(0);

      // Detalhamento (RF060): os lançamentos somam exatamente o indicador.
      const facts = (
        await api
          .get('/api/v1/dashboard/facts')
          .query({ month: thisMonth(), type: 'expense', status: 'realized' })
          .expect(200)
      ).body as CategoryFact[];
      expect(facts.reduce((sum, fact) => sum + fact.amountCents, 0)).toBe(120_000);
    });

    it('filtros de categoria e situação e comparação com o mês anterior (RF052, RF055)', async () => {
      const { account, entry, summary, find } = await setup();
      const checking = await account('Corrente', 500_000);
      const lastMonthDay = monthBounds(previousMonth()).to;
      await entry('expense', 'Supermercado', 40_000, checking.id, {
        due: lastMonthDay,
        settledOn: lastMonthDay,
      });
      await entry('expense', 'Supermercado', 60_000, checking.id, {
        due: today(),
        settledOn: today(),
      });
      await entry('expense', 'Aluguel', 90_000, checking.id, { due: today(), settledOn: today() });

      const food = await summary({
        compareMonth: previousMonth(),
        categoryId: find('Alimentação').id,
      });
      expect(food.expense).toEqual({
        realizedCents: 60_000,
        forecastCents: 0,
        compareRealizedCents: 40_000,
      });
      const forecastOnly = await summary({ status: 'forecast' });
      expect(forecastOnly.expense).toEqual({
        realizedCents: 0,
        forecastCents: 0,
        compareRealizedCents: null,
      });
    });

    it('evolução: meses antes da primeira conta ficam sem saldo (nulo, não zero)', async () => {
      const { account, entry, api } = await setup();
      const checking = await account('Corrente', 200_000);
      await entry('income', 'Renda Extra', 30_000, checking.id, {
        due: today(),
        settledOn: today(),
      });
      const evolution = (
        await api
          .get('/api/v1/dashboard/evolution')
          .query({ month: thisMonth(), months: '6' })
          .expect(200)
      ).body as Evolution;
      expect(evolution.months).toHaveLength(6);
      expect(evolution.months[0]?.endBalanceCents).toBeNull();
      expect(evolution.months.at(-2)).toMatchObject({ endBalanceCents: 200_000, incomeCents: 0 });
      expect(evolution.months.at(-1)).toMatchObject({
        endBalanceCents: 230_000,
        incomeCents: 30_000,
      });
    });
  });

  describe('previsão e vencimentos (RF056, RF057, RN020, Q-22)', () => {
    it('soma pendências e faturas uma única vez, sem transferências internas; atrasados contam hoje', async () => {
      const { account, entry, transfer, forecast, api, find } = await setup();
      const checking = await account('Corrente', 100_000);
      const savings = await account('Poupança', 50_000, 'savings');
      await entry('income', 'Salário', 30_000, checking.id, { due: addDays(today(), 10) });
      await entry('expense', 'Água', 5_000, checking.id, { due: addDays(today(), -1) });
      await transfer(checking.id, savings.id, 20_000, addDays(today(), 5));
      const card = (
        await api
          .post('/api/v1/cards')
          .send({
            name: 'Cartão',
            brand: 'visa',
            limitCents: 1_000_000,
            closingDay: 10,
            dueDay: 17,
            color: 'violet',
            icon: 'credit-card',
          })
          .expect(201)
      ).body as Card;
      await api
        .post('/api/v1/purchases')
        .send({
          cardId: card.id,
          description: 'Geladeira',
          totalCents: 30_000,
          date: today(),
          installments: 3,
          categoryId: find('Compras').id,
        })
        .expect(201);

      const all = await forecast({ horizon: '365' });
      expect(all).toMatchObject({
        startBalanceCents: 150_000,
        incomeCents: 30_000,
        expenseCents: 5_000,
        // 3 parcelas = valor total da compra, uma vez só (pela fatura).
        invoicesCents: 30_000,
        transfersCents: 0,
        endBalanceCents: 145_000,
        overdue: { count: 1, incomeCents: 0, expenseCents: 5_000 },
      });
      expect(all.points[0]).toEqual({ date: today(), balanceCents: 145_000 });

      // Por conta, a transferência agendada conta; a fatura (sem conta padrão) não.
      const one = await forecast({ horizon: '90', accountId: checking.id });
      expect(one).toMatchObject({
        startBalanceCents: 100_000,
        transfersCents: -20_000,
        invoicesCents: 0,
        endBalanceCents: 105_000,
      });

      const upcoming = (await api.get('/api/v1/dashboard/upcoming').expect(200)).body as Upcoming;
      expect(upcoming.items[0]).toMatchObject({ overdue: true, remainingCents: 5_000 });
      expect(upcoming.items.some((item) => item.kind === 'income')).toBe(false);
      const all30 = (await api.get('/api/v1/dashboard/upcoming').query({ days: '30' }).expect(200))
        .body as Upcoming;
      expect(all30.items.some((item) => item.kind === 'income')).toBe(true);
      expect(errorCode(await api.get('/api/v1/dashboard/upcoming').query({ days: '31' }))).toBe(
        'VALIDATION_ERROR',
      );
    });

    it('isolamento: filtro com conta de outro usuário → 404; dados próprios não vazam', async () => {
      const a = await setup();
      const b = await setup();
      const accountA = await a.account('Corrente A', 77_000);
      for (const path of ['summary', 'evolution', 'facts'])
        await b.api
          .get(`/api/v1/dashboard/${path}`)
          .query({ month: thisMonth(), accountId: accountA.id })
          .expect(404);
      await b.api.get('/api/v1/dashboard/forecast').query({ accountId: accountA.id }).expect(404);
      await b.api.get('/api/v1/dashboard/upcoming').query({ accountId: accountA.id }).expect(404);
      expect((await b.summary()).balanceCents).toBe(0);
    });
  });

  describe('demonstração (RF131, RN031, Q-25)', () => {
    const startDemo = async () => {
      const started = Date.now();
      const response = await request(app.getHttpServer())
        .post('/api/v1/auth/demo')
        .set('X-Opelaris-Client', 'web')
        .expect(201);
      const body = response.body as AuthResponse;
      return {
        elapsed: Date.now() - started,
        body,
        cookie: refreshCookieFrom(response),
        api: authed(app, body.accessToken),
      };
    };

    it('cria em menos de 3 s, com dados fictícios coerentes e isolados', async () => {
      const demo = await startDemo();
      expect(demo.elapsed).toBeLessThan(3_000);
      expect(demo.body.user.isDemo).toBe(true);
      const expiresIn = Date.parse(demo.body.user.demoExpiresAt ?? '') - Date.now();
      expect(expiresIn).toBeGreaterThan(23 * 3600_000);
      expect(expiresIn).toBeLessThanOrEqual(24 * 3600_000);

      const accounts = (await demo.api.get('/api/v1/accounts').expect(200)).body as {
        items: Account[];
      };
      expect(accounts.items.map((item) => item.name).sort()).toEqual([
        'Carteira',
        'Conta Corrente',
        'Poupança',
      ]);
      const summary = (
        await demo.api.get('/api/v1/dashboard/summary').query({ month: thisMonth() }).expect(200)
      ).body as DashboardSummary;
      expect(summary.balanceCents).toBeGreaterThan(0);
      expect(summary.recent.length).toBe(5);

      // Isolamento: outra demonstração e um usuário real não enxergam esta conta.
      const other = await startDemo();
      const real = await registerUser(app);
      for (const api of [other.api, authed(app, real.accessToken)])
        await api.get(`/api/v1/accounts/${accounts.items[0]?.id}`).expect(404);
    });

    it('recusa início vindo de outro site (CSRF), sem criar cookie', async () => {
      const server = app.getHttpServer();
      const noHeader = await request(server).post('/api/v1/auth/demo');
      const badOrigin = await request(server)
        .post('/api/v1/auth/demo')
        .set('X-Opelaris-Client', 'web')
        .set('Origin', 'https://outro-site.example');
      for (const response of [noHeader, badOrigin]) {
        expect(response.status).toBe(403);
        expect(refreshCookieFrom(response)).toBe('');
      }
    });

    it('permite editar dados fictícios, mas não e-mail, senha nem exclusão da conta', async () => {
      const { api } = await startDemo();
      await api
        .patch('/api/v1/users/me')
        .send({ fullName: 'Visitante Editado', phone: '(11) 98765-4321' })
        .expect(200);
      const blocked = [
        api
          .post('/api/v1/users/me/password')
          .send({ currentPassword: 'x', newPassword: 'outra senha forte' }),
        api
          .post('/api/v1/users/me/email-change')
          .send({ newEmail: 'novo@exemplo.com', currentPassword: 'x' }),
        api.delete('/api/v1/users/me').send({ currentPassword: 'x', confirmation: 'EXCLUIR' }),
      ];
      for (const pending of blocked) {
        const response = await pending;
        expect(response.status).toBe(403);
        expect(errorCode(response)).toBe('DEMO_RESTRICTED');
      }
    });

    it('sair apaga tudo na hora; usuário real não pode usar a rota', async () => {
      const real = await registerUser(app);
      const refused = await authed(app, real.accessToken).post('/api/v1/auth/demo/end');
      expect(errorCode(refused)).toBe('NOT_DEMO');

      const demo = await startDemo();
      await demo.api.post('/api/v1/auth/demo/end').expect(204);
      await demo.api.get('/api/v1/accounts').expect(401);
      const { id } = demo.body.user;
      expect(await count(app, 'SELECT COUNT(*)::int AS n FROM users WHERE id = $1', [id])).toBe(0);
      expect(
        await count(app, 'SELECT COUNT(*)::int AS n FROM workspaces WHERE owner_user_id = $1', [
          id,
        ]),
      ).toBe(0);
    });

    it('expirada: não renova a sessão e é apagada na próxima limpeza', async () => {
      const demo = await startDemo();
      const { id } = demo.body.user;
      await app
        .get(DataSource)
        .query(`UPDATE users SET demo_expires_at = now() - interval '1 minute' WHERE id = $1`, [
          id,
        ]);
      await refresh(app, demo.cookie).expect(401);
      await startDemo();
      expect(await count(app, 'SELECT COUNT(*)::int AS n FROM users WHERE id = $1', [id])).toBe(0);
    });
  });
});
