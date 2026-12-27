import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  type Account,
  addDays,
  type Category,
  type CategoryFact,
  DEFAULT_TIMEZONE,
  installmentDate,
  type PersonDetail,
  type Statement,
  todayInTimezone,
  type TransactionDetail,
  type TransactionList,
  type Upcoming,
} from '@opelaris/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { authed, errorCode, registerUser } from './support/auth-helpers.js';
import { createTestApp } from './support/create-test-app.js';

const today = () => todayInTimezone(DEFAULT_TIMEZONE);

describe('Receitas e despesas parceladas em contas (Q-35, integração com PostgreSQL)', () => {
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
    const category = (type: 'income' | 'expense') => {
      const found = categories.find((item) => item.type === type && !item.isSystem);
      if (!found) throw new Error(`Categoria de ${type} ausente`);
      return found;
    };
    const account = (
      await api
        .post('/api/v1/accounts')
        .send({
          name: 'Conta',
          type: 'checking',
          initialBalanceCents: 500_000,
          initialBalanceDate: '2025-01-01',
          color: 'blue',
          icon: 'landmark',
        })
        .expect(201)
    ).body as Account;
    const due = addDays(today(), 5);
    const body = (overrides: Record<string, unknown> = {}) => ({
      type: 'expense',
      accountId: account.id,
      description: 'Sofá',
      amountCents: 10_000,
      categoryId: category('expense').id,
      date: due,
      dueDate: due,
      installment: { current: 3, count: 6, amountIs: 'installment' },
      ...overrides,
    });
    const create = async (overrides: Record<string, unknown> = {}) =>
      (await api.post('/api/v1/transactions').send(body(overrides)).expect(201))
        .body as TransactionDetail;
    const get = async (id: string) =>
      (await api.get(`/api/v1/transactions/${id}`).expect(200)).body as TransactionDetail;
    const list = async () =>
      (
        (await api.get('/api/v1/transactions?sort=dueDate&order=asc&pageSize=100').expect(200))
          .body as TransactionList
      ).items;
    const balance = async () =>
      ((await api.get(`/api/v1/accounts/${account.id}`).expect(200)).body as Account).balanceCents;
    return { api, account, category, due, body, create, get, list, balance };
  }

  it('começa na parcela atual: 3 de 6 lança só da 3 à 6, uma por mês, sem mexer no saldo', async () => {
    const { create, list, balance, due } = await setup();
    const first = await create();
    expect(first.installment).toEqual({ number: 3, count: 6 });
    expect(first.installments.map((item) => item.number)).toEqual([3, 4, 5, 6]);

    const items = await list();
    expect(items).toHaveLength(4);
    items.forEach((item, index) => {
      expect(item).toMatchObject({
        description: 'Sofá',
        amountCents: 10_000,
        status: 'pending',
        date: installmentDate(due, index),
        dueDate: installmentDate(due, index),
        installment: { number: 3 + index, count: 6 },
      });
    });
    expect(await balance()).toBe(500_000);
  });

  it('receita com valor total: divide por todas as parcelas, com soma exata', async () => {
    const { create, category } = await setup();
    const income = { type: 'income', categoryId: category('income').id, amountCents: 10_000 };
    const all = await create({
      ...income,
      installment: { current: 1, count: 3, amountIs: 'total' },
    });
    expect(all.type).toBe('income');
    expect(all.installments.map((item) => item.amountCents)).toEqual([3334, 3333, 3333]);
    const rest = await create({
      ...income,
      installment: { current: 2, count: 3, amountIs: 'total' },
    });
    expect(rest.installments.map((item) => item.amountCents)).toEqual([3333, 3333]);
  });

  it('"já foi paga" quita só a parcela atual; pagar e editar valem para uma parcela', async () => {
    const { api, create, get, balance } = await setup();
    const first = await create({ date: today(), dueDate: today(), settledOn: today() });
    expect(first.installments.map((item) => item.status)).toEqual([
      'paid',
      'pending',
      'pending',
      'pending',
    ]);
    expect(await balance()).toBe(490_000);

    const next = await get(first.installments[1]?.id ?? '');
    await api
      .put(`/api/v1/transactions/${next.id}`)
      .send({
        description: next.description,
        amountCents: 12_000,
        categoryId: next.category.id,
        accountId: next.account.id,
        date: next.date,
        dueDate: next.dueDate,
        version: next.version,
      })
      .expect(200);
    expect((await get(first.id)).installments.map((item) => item.amountCents)).toEqual([
      10_000, 12_000, 10_000, 10_000,
    ]);
  });

  it('exclui só uma parcela ou também as próximas, sem tocar nas que tiveram pagamento', async () => {
    const { api, create, list, balance } = await setup();
    const first = await create();
    const other = await create({ description: 'Outra' });
    const [, fourth, fifth] = first.installments;
    await api
      .post(`/api/v1/transactions/${fifth?.id}/settlements`)
      .send({ amountCents: 4_000, settledOn: today() })
      .expect(201);
    await api.delete(`/api/v1/transactions/${first.id}`).expect(204);
    const numbers = async (description: string) =>
      (await list())
        .filter((item) => item.description === description)
        .map((item) => item.installment?.number);
    expect(await numbers('Sofá')).toEqual([4, 5, 6]);
    await api.delete(`/api/v1/transactions/${fourth?.id}?scope=following`).expect(204);
    expect(await numbers('Sofá')).toEqual([5]);
    expect(await numbers('Outra')).toEqual([3, 4, 5, 6]);
    expect(await balance()).toBe(496_000);

    // A própria parcela com pagamento não pode ser excluída, e nada muda.
    const paid = other.installments[0]?.id;
    await api
      .post(`/api/v1/transactions/${paid}/settlements`)
      .send({ amountCents: 10_000, settledOn: today() })
      .expect(201);
    const refused = await api.delete(`/api/v1/transactions/${paid}?scope=following`).expect(409);
    expect(errorCode(refused)).toBe('INVALID_STATE');
    expect(await numbers('Outra')).toEqual([3, 4, 5, 6]);
  });

  it('mostra o número da parcela em vencimentos, gastos, extrato e na pessoa', async () => {
    const { api, account, create, category } = await setup();
    const person = (
      await api
        .post('/api/v1/people')
        .send({ name: 'Ana', phone: '11987654321', remindersEnabled: false })
        .expect(201)
    ).body as PersonDetail;
    const first = await create({ date: today(), dueDate: today(), personId: person.id });
    const upcoming = (await api.get('/api/v1/dashboard/upcoming?days=7').expect(200))
      .body as Upcoming;
    expect(upcoming.items.map((item) => item.description)).toEqual(['Sofá (3/6)']);

    const facts = (
      await api
        .get(
          `/api/v1/analytics/categories/${category('expense').id}/entries?month=${today().slice(0, 7)}`,
        )
        .expect(200)
    ).body as CategoryFact[];
    expect(facts).toHaveLength(1);
    expect(facts[0]).toMatchObject({ installmentNumber: 3, installmentsCount: 6 });

    const detail = (await api.get(`/api/v1/people/${person.id}`).expect(200)).body as PersonDetail;
    expect(detail.openCents).toBe(40_000);
    expect(detail.openItems[0]?.description).toBe('Sofá (3/6)');

    await api
      .post(`/api/v1/transactions/${first.id}/settlements`)
      .send({ amountCents: 10_000, settledOn: today() })
      .expect(201);
    const statement = (await api.get(`/api/v1/accounts/${account.id}/statement`).expect(200))
      .body as Statement;
    expect(statement.items[0]?.description).toBe('Sofá (3/6)');
  });

  it('valida o parcelamento e desfaz tudo se uma parte falhar', async () => {
    const { api, body, list } = await setup();
    const invalid = [
      { current: 7, count: 6, amountIs: 'installment' },
      { current: 0, count: 6, amountIs: 'installment' },
      { current: 1, count: 1, amountIs: 'installment' },
      { current: 1, count: 121, amountIs: 'installment' },
      { current: 1, count: 6 },
    ];
    for (const installment of invalid) {
      await api.post('/api/v1/transactions').send(body({ installment })).expect(400);
    }
    await api
      .post('/api/v1/transactions')
      .send(body({ amountCents: 5, installment: { current: 1, count: 6, amountIs: 'total' } }))
      .expect(400);
    await api
      .post('/api/v1/transactions')
      .send(body({ settledOn: addDays(today(), 1) }))
      .expect(422);
    expect(await list()).toHaveLength(0);
  });

  it('CT003: parcelas de outro usuário → 404', async () => {
    const owner = await setup();
    const intruder = await setup();
    const first = await owner.create();
    await intruder.api.get(`/api/v1/transactions/${first.id}`).expect(404);
    await intruder.api.delete(`/api/v1/transactions/${first.id}?scope=following`).expect(404);
    expect(await owner.list()).toHaveLength(4);
  });
});
