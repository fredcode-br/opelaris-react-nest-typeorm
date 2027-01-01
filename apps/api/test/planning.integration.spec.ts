import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  type Account,
  type BudgetMonth,
  type BudgetRepeatResult,
  type Card,
  type Category,
  type CategoryAnalysis,
  type CategoryFact,
  DEFAULT_TIMEZONE,
  type ExpenseLimit,
  yearMonthKey,
  type IncomeGoal,
  parseYearMonth,
  type PurchaseDetail,
  shiftYearMonth,
  todayInTimezone,
  type TransactionDetail,
} from '@opelaris/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { authed, errorCode, registerUser } from './support/auth-helpers.js';
import { createTestApp } from './support/create-test-app.js';

const today = () => todayInTimezone(DEFAULT_TIMEZONE);
const thisMonth = () => today().slice(0, 7);
const shift = (month: string, delta: number) => {
  const parsed = parseYearMonth(month);
  if (!parsed) throw new Error('mês inválido');
  return yearMonthKey(shiftYearMonth(parsed, delta));
};

describe('Planejamento: gastos por categoria, limites e metas (integração com PostgreSQL)', () => {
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
    const account = (
      await api
        .post('/api/v1/accounts')
        .send({
          name: 'Conta',
          type: 'checking',
          initialBalanceCents: 1_000_000,
          initialBalanceDate: '2026-01-01',
          color: 'blue',
          icon: 'landmark',
        })
        .expect(201)
    ).body as Account;
    /** Lançamento pago hoje (ou pendente, com `settled: false`). */
    const entry = async (
      type: 'expense' | 'income',
      category: string,
      amountCents: number,
      settled = true,
    ) =>
      (
        await api
          .post('/api/v1/transactions')
          .send({
            type,
            description: `${category} ${amountCents}`,
            amountCents,
            categoryId: find(category).id,
            accountId: account.id,
            date: today(),
            dueDate: today(),
            settledOn: settled ? today() : null,
          })
          .expect(201)
      ).body as TransactionDetail;
    const budget = (category: string, amountCents: number, month = thisMonth()) =>
      api.post('/api/v1/budgets').send({ categoryId: find(category).id, month, amountCents });
    const month = async (value = thisMonth()) =>
      (await api.get('/api/v1/budgets').query({ month: value }).expect(200)).body as BudgetMonth;
    const analysis = async (query: Record<string, string>) =>
      (await api.get('/api/v1/analytics/categories').query(query).expect(200))
        .body as CategoryAnalysis;
    const createCard = async () =>
      (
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
    return { api, find, account, entry, budget, month, analysis, createCard };
  }

  describe('gastos por categoria (RF133, RN034)', () => {
    it('CT017 / US014: R$ 100 diretos + R$ 200 em subcategoria = R$ 300, sem duplicidade', async () => {
      const { entry, analysis, find } = await setup();
      await entry('expense', 'Alimentação', 10_000);
      await entry('expense', 'Supermercado', 20_000);
      await entry('expense', 'Supermercado', 7_000, false);
      await entry('income', 'Salário', 500_000);

      const result = await analysis({ month: thisMonth() });
      const food = result.items.find((item) => item.category.id === find('Alimentação').id);
      expect(food).toMatchObject({
        realizedCents: 30_000,
        forecastCents: 7_000,
        directRealizedCents: 10_000,
        compareRealizedCents: null,
      });
      expect(food?.children).toEqual([
        expect.objectContaining({
          category: expect.objectContaining({ name: 'Supermercado' }),
          realizedCents: 20_000,
          forecastCents: 7_000,
        }),
      ]);
      expect(result.totals.realizedCents).toBe(30_000);
      expect(result.items.some((item) => item.category.type === 'income')).toBe(false);

      const income = await analysis({ month: thisMonth(), type: 'income' });
      expect(income.totals.realizedCents).toBe(500_000);
    });

    it('RN033 / RN001: transferências e cancelamentos não contam; estorno reduz o realizado', async () => {
      const { api, account, entry, analysis } = await setup();
      const other = (
        await api
          .post('/api/v1/accounts')
          .send({
            name: 'Outra',
            type: 'savings',
            initialBalanceCents: 0,
            initialBalanceDate: '2026-01-01',
            color: 'emerald',
            icon: 'piggy-bank',
          })
          .expect((response) => {
            if (response.status !== 201) throw new Error(JSON.stringify(response.body));
          })
      ).body as Account;
      await api
        .post('/api/v1/transfers')
        .send({
          fromAccountId: account.id,
          toAccountId: other.id,
          amountCents: 50_000,
          date: today(),
          description: 'Reserva',
        })
        .expect((response) => {
          if (response.status !== 201) throw new Error(JSON.stringify(response.body));
        });
      const canceled = await entry('expense', 'Lazer', 9_000);
      await api.post(`/api/v1/transactions/${canceled.id}/cancel`).expect(200);
      const reversed = await entry('expense', 'Lazer', 4_000);
      const [settlement] = reversed.settlements;
      await api
        .post(`/api/v1/transactions/${reversed.id}/settlements/${settlement?.id}/reverse`)
        .expect(200);
      await entry('expense', 'Lazer', 1_500);

      const result = await analysis({ month: thisMonth() });
      expect(result.totals).toMatchObject({ realizedCents: 1_500, forecastCents: 4_000 });
    });

    it('cartão: parcela conta no mês do vencimento da fatura (RN021); pagar a fatura não duplica', async () => {
      const { api, account, find, analysis, createCard } = await setup();
      const card = await createCard();
      const purchase = (
        await api
          .post('/api/v1/purchases')
          .send({
            cardId: card.id,
            description: 'Mercado do mês',
            totalCents: 30_000,
            date: today(),
            installments: 3,
            categoryId: find('Supermercado').id,
          })
          .expect(201)
      ).body as PurchaseDetail;
      const [first] = purchase.installments;
      const dueMonth = first?.dueDate?.slice(0, 7) ?? '';
      const before = await analysis({ month: dueMonth });
      expect(before.totals.realizedCents).toBe(10_000);

      await api
        .post(`/api/v1/invoices/${first?.invoiceId}/payments`)
        .send({ accountId: account.id, amountCents: 10_000, paidOn: today() })
        .expect(201);
      const after = await analysis({ month: dueMonth });
      expect(after.totals.realizedCents).toBe(10_000);

      await api
        .post(`/api/v1/purchases/${purchase.id}/refunds`)
        .send({ amountCents: 2_500 })
        .expect(200);
      const refunded = (await api.get(`/api/v1/purchases/${purchase.id}`).expect(200))
        .body as PurchaseDetail;
      const creditMonth = refunded.credits[0]?.dueDate.slice(0, 7) ?? '';
      const withCredit = await analysis({ month: creditMonth });
      // O crédito vai para a próxima fatura sem pagamento (2ª parcela): 100 − 25.
      expect(withCredit.totals.realizedCents).toBe(7_500);
    });

    it('Q-20: parcelas pagas fora do Opelaris não entram nos gastos', async () => {
      const { api, find, analysis, createCard } = await setup();
      const card = await createCard();
      const date = `${shift(thisMonth(), -4)}-05`;
      const purchase = (
        await api
          .post('/api/v1/purchases')
          .send({
            cardId: card.id,
            description: 'Geladeira antiga',
            totalCents: 60_000,
            date,
            installments: 6,
            paidOutsideCount: 3,
            categoryId: find('Compras').id,
          })
          .expect(201)
      ).body as PurchaseDetail;
      expect(purchase.installments.filter((item) => item.status === 'paid_outside')).toHaveLength(
        3,
      );
      // Do mês da compra até hoje, só entram as parcelas com fatura no Opelaris.
      for (let offset = -4; offset <= 0; offset += 1) {
        const month = shift(thisMonth(), offset);
        const billed = purchase.installments
          .filter((item) => item.invoiceId && item.dueDate?.startsWith(month))
          .reduce((total, item) => total + item.amountCents, 0);
        expect((await analysis({ month })).totals.realizedCents).toBe(billed);
      }
    });

    it('comparação com outro mês e detalhamento dos lançamentos', async () => {
      const { api, entry, analysis, find } = await setup();
      await entry('expense', 'Supermercado', 12_000);
      await entry('expense', 'Alimentação', 3_000, false);
      const result = await analysis({ month: thisMonth(), compareMonth: shift(thisMonth(), -1) });
      expect(result.compareMonth).toBe(shift(thisMonth(), -1));
      expect(result.totals.compareRealizedCents).toBe(0);
      expect(result.items[0]?.compareRealizedCents).toBe(0);

      const facts = (
        await api
          .get(`/api/v1/analytics/categories/${find('Alimentação').id}/entries`)
          .query({ month: thisMonth() })
          .expect(200)
      ).body as CategoryFact[];
      expect(facts).toHaveLength(2);
      expect(facts.map((fact) => fact.status).sort()).toEqual(['forecast', 'realized']);
      expect(facts.find((fact) => fact.status === 'realized')).toMatchObject({
        amountCents: 12_000,
        source: 'settlement',
        sourceName: 'Conta',
        category: expect.objectContaining({ name: 'Supermercado' }),
      });
    });
  });

  describe('limites de despesa e metas de receita (LR011)', () => {
    it('CT019: alerta aos R$ 400 e R$ 500; R$ 550 registra excesso sem bloquear', async () => {
      const { entry, budget, month } = await setup();
      await budget('Alimentação', 50_000).expect(201);
      const limit = async () => (await month()).expenseLimits[0] as ExpenseLimit;

      await entry('expense', 'Supermercado', 39_900);
      expect(await limit()).toMatchObject({ status: 'within', percent: 79 });
      await entry('expense', 'Alimentação', 100);
      expect(await limit()).toMatchObject({ status: 'warning', percent: 80, usedCents: 40_000 });
      await entry('expense', 'Restaurante', 10_000);
      expect(await limit()).toMatchObject({ status: 'reached', percent: 100 });
      await entry('expense', 'Delivery', 5_000);
      expect(await limit()).toMatchObject({
        status: 'exceeded',
        percent: 110,
        usedCents: 55_000,
        remainingCents: -5_000,
        includesSubcategories: true,
      });
    });

    it('Q-19: o comprometido aparece como previsão, sem disparar o alerta', async () => {
      const { entry, budget, month } = await setup();
      await budget('Casa e Moradia', 100_000).expect(201);
      await entry('expense', 'Aluguel', 70_000, false);
      await entry('expense', 'Condomínio', 10_000);
      const [limit] = (await month()).expenseLimits;
      expect(limit).toMatchObject({
        usedCents: 10_000,
        committedCents: 70_000,
        remainingCents: 20_000,
        status: 'within',
        percent: 10,
      });
    });

    it('CT018 / US015: meta de R$ 1.000, R$ 600 recebidos e R$ 200 pendentes', async () => {
      const { entry, budget, month } = await setup();
      await budget('Salário', 100_000).expect(201);
      await entry('income', 'Salário', 60_000);
      await entry('income', 'Salário', 20_000, false);
      const result = await month();
      expect(result.incomeGoals[0] as IncomeGoal).toMatchObject({
        kind: 'income_goal',
        receivedCents: 60_000,
        forecastCents: 20_000,
        missingCents: 40_000,
        percent: 60,
        status: 'in_progress',
      });
      expect(result.totals.income).toMatchObject({ plannedCents: 100_000, missingCents: 40_000 });
      await entry('income', 'Salário', 40_000);
      expect((await month()).incomeGoals[0]?.status).toBe('achieved');
    });

    it('RN027: limite da subcategoria fica contido no da superior e não soma de novo', async () => {
      const { entry, budget, month } = await setup();
      await budget('Alimentação', 80_000).expect(201);
      await budget('Supermercado', 50_000).expect(201);
      await entry('expense', 'Supermercado', 30_000);
      const result = await month();
      const child = result.expenseLimits.find((item) => item.category.name === 'Supermercado');
      expect(child).toMatchObject({ coveredByParent: true, usedCents: 30_000 });
      expect(result.totals.expense).toMatchObject({ plannedCents: 80_000, usedCents: 30_000 });
    });

    it('RN032: valor positivo, único por categoria e mês; categoria arquivada recusada', async () => {
      const { api, budget, find } = await setup();
      expect((await budget('Lazer', 0).expect(400)).status).toBe(400);
      await budget('Lazer', 20_000).expect(201);
      expect(errorCode(await budget('Lazer', 30_000).expect(409))).toBe('BUDGET_EXISTS');
      await budget('Lazer', 30_000, shift(thisMonth(), 1)).expect(201);

      await api.post(`/api/v1/categories/${find('Educação').id}/archive`).expect(200);
      expect(errorCode(await budget('Educação', 10_000).expect(422))).toBe('CATEGORY_ARCHIVED');
    });

    it('RF108: altera o valor com controle de versão e registra histórico; exclui', async () => {
      const { api, budget } = await setup();
      const created = (await budget('Lazer', 20_000).expect(201)).body as ExpenseLimit;
      const updated = (
        await api
          .put(`/api/v1/budgets/${created.id}`)
          .send({ amountCents: 25_000, description: 'Férias', version: created.version })
          .expect(200)
      ).body as ExpenseLimit;
      expect(updated).toMatchObject({ amountCents: 25_000, description: 'Férias' });
      const stale = await api
        .put(`/api/v1/budgets/${created.id}`)
        .send({ amountCents: 1, version: created.version })
        .expect(409);
      expect(errorCode(stale)).toBe('VERSION_CONFLICT');
      const history = (await api.get(`/api/v1/budgets/${created.id}/history`).expect(200)).body as {
        summary: string;
      }[];
      expect(history[0]?.summary).toMatch(/valor: R\$\s200,00 → R\$\s250,00/);

      await api.delete(`/api/v1/budgets/${created.id}`).expect(204);
      await api.get(`/api/v1/budgets/${created.id}`).expect(404);
    });

    it('Q-21: repetir nos próximos meses não altera os que já têm valor; copiar do mês anterior', async () => {
      const { api, budget, month, find } = await setup();
      const base = (await budget('Lazer', 20_000).expect(201)).body as ExpenseLimit;
      await budget('Lazer', 35_000, shift(thisMonth(), 2)).expect(201);
      const repeated = (
        await api.post(`/api/v1/budgets/${base.id}/repeat`).send({ months: 3 }).expect(200)
      ).body as BudgetRepeatResult;
      expect(repeated).toEqual({ created: 2, skipped: 1 });
      expect((await month(shift(thisMonth(), 1))).expenseLimits[0]?.amountCents).toBe(20_000);
      expect((await month(shift(thisMonth(), 2))).expenseLimits[0]?.amountCents).toBe(35_000);
      expect((await month(shift(thisMonth(), 3))).expenseLimits[0]?.amountCents).toBe(20_000);
      expect(
        (await api.post(`/api/v1/budgets/${base.id}/repeat`).send({ months: 13 }).expect(400))
          .status,
      ).toBe(400);

      // Copiar: só categorias ativas e sem sobrescrever.
      await budget('Salário', 300_000, shift(thisMonth(), 3)).expect(201);
      await budget('Educação', 10_000, shift(thisMonth(), 3)).expect(201);
      await api.post(`/api/v1/categories/${find('Educação').id}/archive`).expect(200);
      const target = shift(thisMonth(), 4);
      expect((await month(target)).previousMonthCount).toBe(3);
      const copied = (await api.post('/api/v1/budgets/copy').send({ month: target }).expect(200))
        .body as BudgetRepeatResult;
      expect(copied).toEqual({ created: 2, skipped: 1 });
      const result = await month(target);
      expect(result.expenseLimits.map((item) => item.category.name)).toEqual(['Lazer']);
      expect(result.incomeGoals[0]?.amountCents).toBe(300_000);
    });

    it('categoria com limite não muda de tipo; excluir a categoria remove os limites dela', async () => {
      const { api } = await setup();
      const category = (
        await api
          .post('/api/v1/categories')
          .send({ name: 'Pets', type: 'expense', color: 'amber', icon: 'heart-pulse' })
          .expect(201)
      ).body as Category;
      const created = (
        await api
          .post('/api/v1/budgets')
          .send({ categoryId: category.id, month: thisMonth(), amountCents: 15_000 })
          .expect(201)
      ).body as ExpenseLimit;
      const locked = await api
        .put(`/api/v1/categories/${category.id}`)
        .send({
          name: 'Pets',
          type: 'income',
          parentId: null,
          color: 'amber',
          icon: 'heart-pulse',
          version: category.version,
        })
        .expect(422);
      expect(errorCode(locked)).toBe('CATEGORY_TYPE_LOCKED');
      await api.post(`/api/v1/categories/${category.id}/delete`).send({}).expect(204);
      await api.get(`/api/v1/budgets/${created.id}`).expect(404);
    });
  });

  it('isolamento: limites, metas e categorias de outro usuário → 404', async () => {
    const owner = await setup();
    const intruder = await setup();
    const created = (await owner.budget('Lazer', 20_000).expect(201)).body as ExpenseLimit;
    const { api } = intruder;
    const attempts = [
      api.get(`/api/v1/budgets/${created.id}`),
      api.put(`/api/v1/budgets/${created.id}`).send({ amountCents: 1, version: 1 }),
      api.delete(`/api/v1/budgets/${created.id}`),
      api.post(`/api/v1/budgets/${created.id}/repeat`).send({ months: 1 }),
      api.get(`/api/v1/budgets/${created.id}/history`),
      api
        .post('/api/v1/budgets')
        .send({ categoryId: owner.find('Lazer').id, month: thisMonth(), amountCents: 1 }),
      api
        .get(`/api/v1/analytics/categories/${owner.find('Lazer').id}/entries`)
        .query({ month: thisMonth() }),
      api.get('/api/v1/budgets/nao-e-uuid'),
    ];
    for (const attempt of attempts) expect((await attempt).status).toBe(404);
    expect((await intruder.month()).expenseLimits).toHaveLength(0);
    expect((await owner.month()).expenseLimits).toHaveLength(1);
  });
});
