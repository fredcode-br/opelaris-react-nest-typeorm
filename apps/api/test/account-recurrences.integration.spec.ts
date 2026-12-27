import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  type Account,
  addDays,
  type Category,
  DEFAULT_TIMEZONE,
  type Forecast,
  type HistoryEvent,
  occurrenceDate,
  type Recurrence,
  type RecurrenceDetail,
  todayInTimezone,
  type TransactionDetail,
  type TransactionList,
  type Upcoming,
} from '@opelaris/shared';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RecurrencesService } from '../src/modules/finance/recurrences.service.js';
import { authed, errorCode, registerUser } from './support/auth-helpers.js';
import { createTestApp } from './support/create-test-app.js';

const today = () => todayInTimezone(DEFAULT_TIMEZONE);

describe('Receitas e despesas recorrentes em contas (Q-33, integração com PostgreSQL)', () => {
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
    const category = (type: 'income' | 'expense', skip = 0) => {
      const found = categories.filter((item) => item.type === type && !item.isSystem)[skip];
      if (!found) throw new Error(`Categoria de ${type} ausente`);
      return found;
    };
    const createAccount = async (name: string, initialBalanceDate = '2025-01-01') =>
      (
        await api
          .post('/api/v1/accounts')
          .send({
            name,
            type: 'checking',
            initialBalanceCents: 500_000,
            initialBalanceDate,
            color: 'blue',
            icon: 'landmark',
          })
          .expect(201)
      ).body as Account;
    const account = await createAccount('Conta');
    const body = (overrides: Record<string, unknown> = {}) => ({
      type: 'expense',
      accountId: account.id,
      description: 'Aluguel',
      amountCents: 150_000,
      categoryId: category('expense').id,
      frequency: 'monthly',
      startDate: today(),
      ...overrides,
    });
    const create = async (overrides: Record<string, unknown> = {}) =>
      (await api.post('/api/v1/recurrences').send(body(overrides)).expect(201))
        .body as RecurrenceDetail;
    const get = async (id: string) =>
      (await api.get(`/api/v1/recurrences/${id}`).expect(200)).body as RecurrenceDetail;
    const edit = (current: RecurrenceDetail, overrides: Record<string, unknown> = {}) => {
      const { startDate: _start, type: _type, ...fields } = body();
      return api.put(`/api/v1/recurrences/${current.id}`).send({
        ...fields,
        nextDate: current.nextDate,
        version: current.version,
        ...overrides,
      });
    };
    const action = async (id: string, name: string, status = 200) =>
      (await api.post(`/api/v1/recurrences/${id}/${name}`).expect(status)).body as RecurrenceDetail;
    const transactions = async () =>
      (
        (await api.get('/api/v1/transactions?sort=dueDate&order=asc&pageSize=100').expect(200))
          .body as TransactionList
      ).items;
    const balance = async () =>
      ((await api.get(`/api/v1/accounts/${account.id}`).expect(200)).body as Account).balanceCents;
    const [row]: { workspace_id: string }[] = await app
      .get(DataSource)
      .query('SELECT workspace_id FROM accounts WHERE id = $1', [account.id]);
    const actor = { workspaceId: row?.workspace_id ?? '', userId: user.user.id };
    /** Simula a passagem do tempo: a série e o que ela lançou voltam `days` dias. */
    const goBack = async (id: string, days: number) => {
      await app.get(DataSource).query(
        `UPDATE recurrences SET start_date = start_date - $2::int, anchor_date = anchor_date - $2::int,
                next_date = next_date - $2::int WHERE id = $1`,
        [id, days],
      );
      await app.get(DataSource).query(
        `UPDATE transactions SET date = date - $2::int, due_date = due_date - $2::int,
                occurrence_date = occurrence_date - $2::int WHERE recurrence_id = $1`,
        [id, days],
      );
    };
    return {
      api,
      account,
      category,
      createAccount,
      body,
      create,
      get,
      edit,
      action,
      transactions,
      balance,
      actor,
      goBack,
    };
  }

  /** Datas mensais a partir de hoje, de `from` a `to` meses à frente. */
  const months = (from: number, to: number, anchor = today()) =>
    Array.from({ length: to - from + 1 }, (_, index) =>
      occurrenceDate(anchor, 'monthly', from + index),
    );

  it('Q-34: lança a de hoje e os próximos 12 meses pendentes, sem mexer no saldo', async () => {
    const { api, create, category, transactions, balance } = await setup();
    const rent = await create();
    expect(rent).toMatchObject({
      type: 'expense',
      card: null,
      account: { name: 'Conta' },
      status: 'active',
      monthsAhead: 12,
      launchedCount: 13,
      nextDate: occurrenceDate(today(), 'monthly', 1),
      purchases: [],
    });
    expect(rent.transactions.map((item) => item.dueDate).reverse()).toEqual(months(0, 12));
    expect(new Set(rent.transactions.map((item) => item.status))).toEqual(new Set(['pending']));
    // Anual que só começa depois do prazo: ainda assim a primeira aparece.
    const salary = await create({
      type: 'income',
      description: 'Bônus',
      frequency: 'annual',
      categoryId: category('income').id,
      startDate: addDays(today(), 500),
    });
    expect(salary).toMatchObject({ type: 'income', launchedCount: 1 });
    const items = await transactions();
    expect(items).toHaveLength(14);
    expect(items.at(-1)).toMatchObject({ description: 'Bônus', recurrenceId: salary.id });
    expect(await balance()).toBe(500_000);
    const upcoming = (await api.get('/api/v1/dashboard/upcoming?days=7').expect(200))
      .body as Upcoming;
    expect(upcoming.items.map((item) => item.description)).toEqual(['Aluguel']);
    const history = (
      await api.get(`/api/v1/transactions/${items[0]?.id ?? ''}/history`).expect(200)
    ).body as HistoryEvent[];
    expect(history[0]?.summary).toBe('Criado automaticamente pela recorrência.');
  });

  it('Q-34: a quantidade de meses à frente muda no cadastro e na edição', async () => {
    const { api, body, create, edit, transactions } = await setup();
    const created = await create({ monthsAhead: 3 });
    expect((await transactions()).map((item) => item.dueDate)).toEqual(months(0, 3));
    const kept = (await transactions()).map((item) => item.id);
    const more = (await edit(created, { monthsAhead: 5 }).expect(200)).body as RecurrenceDetail;
    expect(more).toMatchObject({ monthsAhead: 5, launchedCount: 6 });
    expect((await transactions()).map((item) => item.dueDate)).toEqual(months(0, 5));
    expect((await transactions()).slice(0, 4).map((item) => item.id)).toEqual(kept);
    const less = (await edit(more, { monthsAhead: 1 }).expect(200)).body as RecurrenceDetail;
    expect(less).toMatchObject({ status: 'active', launchedCount: 2 });
    expect((await transactions()).map((item) => item.dueDate)).toEqual(months(0, 1));
    await api
      .post('/api/v1/recurrences')
      .send(body({ monthsAhead: 61 }))
      .expect(400);
    await api
      .post('/api/v1/recurrences')
      .send(body({ frequency: 'daily', monthsAhead: 13 }))
      .expect(400);
  });

  it('já pagas até hoje: cada uma no próprio dia; as próximas seguem pendentes', async () => {
    const { api, body, create, balance, createAccount } = await setup();
    const created = await create({
      startDate: addDays(today(), -14),
      frequency: 'weekly',
      amountCents: 1_000,
      monthsAhead: 1,
      pastSettled: true,
    });
    expect(created.transactions.slice(-4).map((item) => item.status)).toEqual([
      'pending',
      'paid',
      'paid',
      'paid',
    ]);
    expect(await balance()).toBe(497_000);
    const recent = await createAccount('Nova', today());
    const early = await api
      .post('/api/v1/recurrences')
      .send(body({ accountId: recent.id, startDate: addDays(today(), -1), pastSettled: true }))
      .expect(422);
    expect((early.body as { error: { details: { path: string }[] } }).error.details[0]?.path).toBe(
      'startDate',
    );
  });

  it('RN012: gerar várias vezes ao mesmo tempo não duplica e completa o prazo', async () => {
    const { create, get, goBack, actor, transactions } = await setup();
    const created = await create({ frequency: 'weekly', monthsAhead: 1 });
    const before = await transactions();
    await goBack(created.id, 14);
    const service = app.get(RecurrencesService);
    await Promise.all([1, 2, 3].map(() => service.launchWorkspace(actor)));
    await service.launchWorkspace(actor);
    expect((await transactions()).map((item) => item.dueDate)).toEqual(
      Array.from({ length: before.length + 2 }, (_, index) => addDays(today(), 7 * (index - 2))),
    );
    expect(await get(created.id)).toMatchObject({
      launchedCount: before.length + 2,
      nextDate: addDays(today(), 7),
    });
  });

  it('RF097: com fim, lança até a última e só encerra depois que ela passa', async () => {
    const { create, get, edit, goBack, actor, transactions } = await setup();
    const created = await create({ maxOccurrences: 6 });
    expect(created).toMatchObject({ status: 'active', launchedCount: 6 });
    expect((await transactions()).map((item) => item.dueDate)).toEqual(months(0, 5));
    const shorter = (
      await edit(created, { endDate: occurrenceDate(today(), 'monthly', 2) }).expect(200)
    ).body as RecurrenceDetail;
    expect(shorter).toMatchObject({ status: 'active', launchedCount: 3, maxOccurrences: null });
    expect((await transactions()).map((item) => item.dueDate)).toEqual(months(0, 2));
    await app.get(RecurrencesService).launchWorkspace(actor);
    expect((await get(created.id)).status).toBe('active');
    await goBack(created.id, 100);
    await app
      .get(DataSource)
      .query('UPDATE recurrences SET end_date = end_date - 100 WHERE id = $1', [created.id]);
    await app.get(RecurrencesService).launchWorkspace(actor);
    expect(await get(created.id)).toMatchObject({ status: 'ended', nextDate: null });
    expect(await transactions()).toHaveLength(3);
  });

  it('RF099: editar muda todas as próximas, nos mesmos lançamentos, e não a que venceu', async () => {
    const { create, edit, createAccount, transactions } = await setup();
    const created = await create({ monthsAhead: 3 });
    const before = await transactions();
    const other = await createAccount('Outra');
    const updated = (
      await edit(created, { amountCents: 160_000, accountId: other.id, monthsAhead: 3 }).expect(200)
    ).body as RecurrenceDetail;
    expect(updated).toMatchObject({
      amountCents: 160_000,
      launchedCount: 4,
      nextDate: created.nextDate,
      account: { id: other.id },
    });
    const after = await transactions();
    expect(after.map((item) => item.id)).toEqual(before.map((item) => item.id));
    expect(after.map((item) => [item.amountCents, item.account.name])).toEqual([
      [150_000, 'Conta'],
      [160_000, 'Outra'],
      [160_000, 'Outra'],
      [160_000, 'Outra'],
    ]);

    // Um mês depois: cada data nova coincide com a antiga do lançamento seguinte.
    const second = occurrenceDate(today(), 'monthly', 2);
    const moved = (await edit(updated, { nextDate: second, monthsAhead: 4 }).expect(200))
      .body as RecurrenceDetail;
    expect(moved.nextDate).toBe(second);
    const shifted = await transactions();
    expect(shifted.map((item) => item.dueDate)).toEqual([today(), ...months(0, 2, second)]);
    expect(shifted.map((item) => item.id)).toEqual(before.map((item) => item.id));

    const weekly = (
      await edit(moved, {
        nextDate: addDays(today(), 3),
        frequency: 'weekly',
        monthsAhead: 1,
      }).expect(200)
    ).body as RecurrenceDetail;
    expect(weekly.nextDate).toBe(addDays(today(), 3));
    expect((await transactions()).slice(0, 3).map((item) => item.dueDate)).toEqual([
      today(),
      addDays(today(), 3),
      addDays(today(), 10),
    ]);
    const stale = await edit(moved).expect(409);
    expect(errorCode(stale)).toBe('VERSION_CONFLICT');
    const launched = await edit(weekly, { nextDate: today() }).expect(422);
    expect(errorCode(launched)).toBe('DATE_INVALID');
  });

  it('RF099: o que o usuário mudou, pagou ou excluiu à frente fica como está', async () => {
    const { api, create, edit, get, action, transactions } = await setup();
    const created = await create({ startDate: addDays(today(), 2), monthsAhead: 5 });
    const [, changed, paid, removed, last] = await transactions();
    if (!changed || !paid || !removed || !last) throw new Error('Lançamentos à frente ausentes');
    await api
      .put(`/api/v1/transactions/${changed.id}`)
      .send({
        description: changed.description,
        amountCents: 99_000,
        categoryId: changed.category.id,
        accountId: changed.account.id,
        date: changed.date,
        dueDate: changed.dueDate,
        version: changed.version,
      })
      .expect(200);
    await api
      .post(`/api/v1/transactions/${paid.id}/settlements`)
      .send({ amountCents: 1_000, settledOn: today() })
      .expect(201);
    await api.delete(`/api/v1/transactions/${removed.id}`).expect(204);

    const current = await get(created.id);
    const moved = addDays(today(), 3);
    await edit(current, { amountCents: 170_000, nextDate: moved, monthsAhead: 5 }).expect(200);
    expect((await transactions()).map((item) => [item.dueDate, item.amountCents])).toEqual([
      [moved, 170_000],
      [changed.dueDate, 99_000],
      [paid.dueDate, 150_000],
      [occurrenceDate(moved, 'monthly', 4), 170_000],
    ]);

    await action(created.id, 'end');
    expect((await transactions()).map((item) => item.id)).toEqual([changed.id, paid.id]);
    const kept = (await api.get(`/api/v1/transactions/${paid.id}`).expect(200))
      .body as TransactionDetail;
    expect(kept).toMatchObject({ status: 'pending', settledCents: 1_000 });
  });

  it('RF100: pausar tira as próximas, retomar as repõe e encerrar preserva as vencidas', async () => {
    const { create, action, transactions, goBack, actor } = await setup();
    const created = await create({ frequency: 'weekly', maxOccurrences: 4 });
    await action(created.id, 'pause');
    expect((await transactions()).map((item) => item.dueDate)).toEqual([today()]);
    await goBack(created.id, 10); // A de há 3 dias cai na pausa.
    await app.get(RecurrencesService).launchWorkspace(actor);
    expect(await transactions()).toHaveLength(1);
    expect(await action(created.id, 'resume')).toMatchObject({
      status: 'active',
      launchedCount: 4,
      nextDate: addDays(today(), 4),
    });
    expect((await transactions()).map((item) => item.dueDate)).toEqual(
      [-10, 4, 11, 18].map((days) => addDays(today(), days)),
    );
    expect(await action(created.id, 'end')).toMatchObject({ status: 'ended', nextDate: null });
    expect((await transactions()).map((item) => item.dueDate)).toEqual([addDays(today(), -10)]);
    await action(created.id, 'resume', 409);
  });

  it('RF102: a previsão conta cada data uma vez', async () => {
    const { api, account, create, category } = await setup();
    await create({ frequency: 'weekly', amountCents: 1_000, startDate: addDays(today(), 1) });
    await create({
      type: 'income',
      categoryId: category('income').id,
      frequency: 'weekly',
      amountCents: 3_000,
      startDate: addDays(today(), 1),
    });
    for (const filter of ['', `&accountId=${account.id}`]) {
      const forecast = (await api.get(`/api/v1/dashboard/forecast?horizon=30${filter}`).expect(200))
        .body as Forecast;
      // Dias 1, 8, 15, 22 e 29.
      expect(forecast).toMatchObject({
        expenseCents: 5_000,
        incomeCents: 15_000,
        endBalanceCents: 510_000,
      });
    }
  });

  it('pessoa: deve só a próxima vez, não o ano inteiro', async () => {
    const { api, create, category } = await setup();
    const person = (
      await api.post('/api/v1/people').send({ name: 'Ana', phone: '11987654321' }).expect(201)
    ).body as { id: string };
    await create({
      type: 'income',
      categoryId: category('income').id,
      amountCents: 10_000,
      personId: person.id,
    });
    const detail = (await api.get(`/api/v1/people/${person.id}`).expect(200)).body as {
      openCents: number;
    };
    expect(detail.openCents).toBe(20_000); // A de hoje e a do mês que vem.
  });

  it('valida destino, tipo e categoria; não passa de conta para cartão', async () => {
    const { api, account, body, category, create, edit } = await setup();
    const card = (
      await api
        .post('/api/v1/cards')
        .send({
          name: 'Cartão',
          brand: 'visa',
          limitCents: 100_000,
          closingDay: 10,
          dueDay: 17,
          color: 'violet',
          icon: 'credit-card',
        })
        .expect(201)
    ).body as { id: string };
    const post = (overrides: Record<string, unknown>) =>
      api.post('/api/v1/recurrences').send(body(overrides));
    await post({ cardId: card.id }).expect(400);
    await post({ accountId: null }).expect(400);
    await post({ accountId: null, cardId: card.id, type: 'income' }).expect(400);
    await post({ categoryId: category('income').id }).expect(422);
    const created = await create();
    await edit(created, { accountId: null, cardId: card.id }).expect(422);
    const list = (await api.get(`/api/v1/recurrences?accountId=${account.id}`).expect(200))
      .body as Recurrence[];
    expect(list.map((item) => item.id)).toEqual([created.id]);
  });

  it('arquivar a conta pausa a recorrência, e a conta não pode ser excluída', async () => {
    const { api, account, create, get } = await setup();
    const created = await create({ startDate: addDays(today(), 5) });
    await api.delete(`/api/v1/accounts/${account.id}`).expect(409);
    await api.post(`/api/v1/accounts/${account.id}/archive`).expect(200);
    expect((await get(created.id)).status).toBe('paused');
    const blocked = await api.post(`/api/v1/recurrences/${created.id}/resume`).expect(422);
    expect(errorCode(blocked)).toBe('ACCOUNT_ARCHIVED');
  });

  it('CT003: recorrência e conta de outro usuário não existem para mim', async () => {
    const owner = await setup();
    const created = await owner.create();
    const stranger = await setup();
    await stranger.api.get(`/api/v1/recurrences/${created.id}`).expect(404);
    await stranger.api.post(`/api/v1/recurrences/${created.id}/end`).expect(404);
    await stranger.api
      .post('/api/v1/recurrences')
      .send(stranger.body({ accountId: owner.account.id }))
      .expect(404);
  });
});
