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
        (await api.get('/api/v1/transactions?sort=dueDate&order=asc').expect(200))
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

  it('despesa e receita: lança a de hoje e deixa a próxima pendente, sem mexer no saldo', async () => {
    const { api, create, category, transactions, balance } = await setup();
    const rent = await create();
    const next = occurrenceDate(today(), 'monthly', 1);
    expect(rent).toMatchObject({
      type: 'expense',
      card: null,
      account: { name: 'Conta' },
      status: 'active',
      launchedCount: 2,
      nextDate: next,
      purchases: [],
    });
    expect(rent.transactions.map((item) => [item.dueDate, item.status])).toEqual([
      [next, 'pending'],
      [today(), 'pending'],
    ]);
    const salary = await create({
      type: 'income',
      description: 'Salário',
      categoryId: category('income').id,
      startDate: addDays(today(), 5),
    });
    expect(salary).toMatchObject({ type: 'income', launchedCount: 1 });
    expect(salary.nextDate).toBe(addDays(today(), 5));
    const items = await transactions();
    expect(items.map((item) => [item.description, item.type, item.recurrenceId])).toEqual([
      ['Aluguel', 'expense', rent.id],
      ['Salário', 'income', salary.id],
      ['Aluguel', 'expense', rent.id],
    ]);
    expect(await balance()).toBe(500_000);
    const upcoming = (await api.get('/api/v1/dashboard/upcoming?days=7').expect(200))
      .body as Upcoming;
    expect(upcoming.items.map((item) => item.description)).toEqual(['Aluguel', 'Salário']);
    const history = (
      await api.get(`/api/v1/transactions/${items[0]?.id ?? ''}/history`).expect(200)
    ).body as HistoryEvent[];
    expect(history[0]?.summary).toBe('Criado automaticamente pela recorrência.');
  });

  it('já pagas até hoje: cada uma no próprio dia; a próxima segue pendente', async () => {
    const { api, body, create, balance, createAccount } = await setup();
    const created = await create({
      startDate: addDays(today(), -14),
      frequency: 'weekly',
      amountCents: 1_000,
      pastSettled: true,
    });
    expect(created.transactions.map((item) => item.status)).toEqual([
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

  it('RN012: gerar várias vezes ao mesmo tempo não duplica e repõe só a próxima', async () => {
    const { create, get, goBack, actor, transactions } = await setup();
    const created = await create({ frequency: 'weekly' });
    await goBack(created.id, 14); // Lançadas: há 14 e há 7 dias. Faltam hoje e a próxima.
    const service = app.get(RecurrencesService);
    await Promise.all([1, 2, 3].map(() => service.launchWorkspace(actor)));
    await service.launchWorkspace(actor);
    expect((await transactions()).map((item) => item.dueDate)).toEqual(
      [-14, -7, 0, 7].map((days) => addDays(today(), days)),
    );
    expect(await get(created.id)).toMatchObject({
      launchedCount: 4,
      nextDate: addDays(today(), 7),
    });
  });

  it('RF097: termina na quantidade', async () => {
    const { create } = await setup();
    const created = await create({ frequency: 'weekly', maxOccurrences: 2 });
    expect(created).toMatchObject({ status: 'ended', launchedCount: 2, nextDate: null });
  });

  it('RF099: editar muda a próxima já pendente, no mesmo lançamento, e não a que venceu', async () => {
    const { create, edit, createAccount, transactions } = await setup();
    const created = await create();
    const before = await transactions();
    const other = await createAccount('Outra');
    const updated = (await edit(created, { amountCents: 160_000, accountId: other.id }).expect(200))
      .body as RecurrenceDetail;
    expect(updated).toMatchObject({
      amountCents: 160_000,
      launchedCount: 2,
      nextDate: created.nextDate,
      account: { id: other.id },
    });
    const after = await transactions();
    expect(after.map((item) => [item.id, item.amountCents, item.account.name])).toEqual([
      [before[0]?.id, 150_000, 'Conta'],
      [before[1]?.id, 160_000, 'Outra'],
    ]);

    const moved = (await edit(updated, { nextDate: addDays(today(), 3) }).expect(200))
      .body as RecurrenceDetail;
    expect(moved).toMatchObject({ launchedCount: 2, nextDate: addDays(today(), 3) });
    expect((await transactions()).map((item) => [item.id, item.dueDate])).toEqual([
      [before[0]?.id, today()],
      [before[1]?.id, addDays(today(), 3)],
    ]);
    const stale = await edit(updated).expect(409);
    expect(errorCode(stale)).toBe('VERSION_CONFLICT');
    const launched = await edit(moved, { nextDate: today() }).expect(422);
    expect(errorCode(launched)).toBe('DATE_INVALID');
  });

  it('RF099: lançamento à frente que o usuário mudou ou pagou em parte fica como está', async () => {
    const { api, create, edit, action, transactions } = await setup();
    const created = await create({ frequency: 'weekly', startDate: addDays(today(), 2) });
    const [ahead] = await transactions();
    if (!ahead) throw new Error('Lançamento à frente ausente');
    await api
      .put(`/api/v1/transactions/${ahead.id}`)
      .send({
        description: ahead.description,
        amountCents: 99_000,
        categoryId: ahead.category.id,
        accountId: ahead.account.id,
        date: ahead.date,
        dueDate: ahead.dueDate,
        version: ahead.version,
      })
      .expect(200);
    const current = (await api.get(`/api/v1/recurrences/${created.id}`)).body as RecurrenceDetail;
    expect(current.nextDate).toBe(addDays(today(), 9));
    await edit(current, { frequency: 'weekly', amountCents: 170_000 }).expect(200);
    expect((await transactions()).map((item) => item.amountCents)).toEqual([99_000]);

    const partial = await create({ description: 'Curso', startDate: addDays(today(), 4) });
    const course = (await transactions()).find((item) => item.recurrenceId === partial.id);
    await api
      .post(`/api/v1/transactions/${course?.id ?? ''}/settlements`)
      .send({ amountCents: 1_000, settledOn: today() })
      .expect(201);
    await action(partial.id, 'end');
    const kept = (await api.get(`/api/v1/transactions/${course?.id ?? ''}`).expect(200))
      .body as TransactionDetail;
    expect(kept).toMatchObject({ status: 'pending', settledCents: 1_000 });
  });

  it('RF100: pausar e encerrar tiram a próxima intocada e preservam as vencidas', async () => {
    const { create, action, transactions, goBack, actor } = await setup();
    const created = await create({ frequency: 'weekly' });
    await action(created.id, 'pause');
    expect((await transactions()).map((item) => item.dueDate)).toEqual([today()]);
    await goBack(created.id, 10); // As de há 3 dias em diante caem na pausa.
    await app.get(RecurrencesService).launchWorkspace(actor);
    expect(await transactions()).toHaveLength(1);
    expect(await action(created.id, 'resume')).toMatchObject({
      status: 'active',
      launchedCount: 2,
      nextDate: addDays(today(), 4),
    });
    expect(await action(created.id, 'end')).toMatchObject({ status: 'ended', nextDate: null });
    expect((await transactions()).map((item) => item.dueDate)).toEqual([addDays(today(), -10)]);
    await action(created.id, 'resume', 409);
  });

  it('RF102: a previsão soma as próximas sem repetir a que já está pendente', async () => {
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
      // Dias 1, 8, 15, 22 e 29: um já lançado, quatro previstos.
      expect(forecast).toMatchObject({
        expenseCents: 5_000,
        incomeCents: 15_000,
        recurringExpenseCents: 4_000,
        recurringIncomeCents: 12_000,
        recurringCents: 0,
        endBalanceCents: 510_000,
      });
    }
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
