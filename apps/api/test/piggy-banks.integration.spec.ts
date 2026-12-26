import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  type Account,
  type AccountList,
  addDays,
  type Category,
  DEFAULT_TIMEZONE,
  type HistoryEvent,
  type PiggyBank,
  type PiggyBankDetail,
  type Statement,
  todayInTimezone,
} from '@opelaris/shared';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { authed, errorCode, registerUser } from './support/auth-helpers.js';
import { createTestApp } from './support/create-test-app.js';

const today = () => todayInTimezone(DEFAULT_TIMEZONE);
const MISSING = '00000000-0000-4000-8000-000000000000';

describe('Cofrinhos (Q-30, integração com PostgreSQL)', () => {
  let app: NestExpressApplication;
  let db: DataSource;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get(DataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  async function setup(initialBalanceCents = 100_000) {
    const user = await registerUser(app);
    const api = authed(app, user.accessToken);
    const createAccount = async (name: string, cents: number) =>
      (
        await api
          .post('/api/v1/accounts')
          .send({
            name,
            type: 'checking',
            initialBalanceCents: cents,
            initialBalanceDate: addDays(today(), -30),
            color: 'blue',
            icon: 'landmark',
          })
          .expect(201)
      ).body as Account;
    const account = await createAccount('Conta Corrente', initialBalanceCents);
    const getAccount = async (id = account.id) =>
      (await api.get(`/api/v1/accounts/${id}`).expect(200)).body as Account;
    const post = (body: Record<string, unknown> = {}) =>
      api
        .post('/api/v1/piggy-banks')
        .send({ accountId: account.id, name: 'Viagem', color: 'sky', icon: 'plane', ...body });
    const create = async (body: Record<string, unknown> = {}) =>
      (await post(body).expect(201)).body as PiggyBankDetail;
    const move = (id: string, action: 'deposit' | 'withdraw', amountCents: number) =>
      api.post(`/api/v1/piggy-banks/${id}/${action}`).send({ amountCents });
    const get = async (id: string) =>
      (await api.get(`/api/v1/piggy-banks/${id}`).expect(200)).body as PiggyBankDetail;
    return { api, account, createAccount, getAccount, post, create, move, get };
  }

  it('guardar e resgatar não mudam o saldo, só o disponível, e ficam fora do extrato e dos gastos', async () => {
    const { api, account, getAccount, create, move } = await setup();
    const bank = await create({ targetCents: 90_000 });
    expect(bank).toMatchObject({ savedCents: 0, percent: 0, missingCents: 90_000, entries: [] });

    await move(bank.id, 'deposit', 40_000).expect(200);
    const after = (await move(bank.id, 'withdraw', 10_000).expect(200)).body as PiggyBankDetail;
    expect(after).toMatchObject({ savedCents: 30_000, percent: 33, missingCents: 60_000 });
    expect(after.entries.map((entry) => entry.amountCents)).toEqual([-10_000, 40_000]);
    expect(after.entries[0]?.date).toBe(today());

    expect(await getAccount()).toMatchObject({
      balanceCents: 100_000,
      savedCents: 30_000,
      availableCents: 70_000,
      hasMovements: true,
    });
    const accounts = (await api.get('/api/v1/accounts').expect(200)).body as AccountList;
    expect(accounts.totalBalanceCents).toBe(100_000);
    const statement = (await api.get(`/api/v1/accounts/${account.id}/statement`).expect(200))
      .body as Statement;
    expect(statement).toMatchObject({ total: 0, closingBalanceCents: 100_000 });
    const summary = await api
      .get(`/api/v1/dashboard/summary?month=${today().slice(0, 7)}`)
      .expect(200);
    expect(summary.body).toMatchObject({
      balanceCents: 100_000,
      income: { realizedCents: 0 },
      expense: { realizedCents: 0 },
    });
  });

  it('só guarda o que está livre na conta, somando todos os cofrinhos dela', async () => {
    const { create, move, get } = await setup();
    const trip = await create();
    const reserve = await create({ name: 'Reserva' });
    await move(trip.id, 'deposit', 70_000).expect(200);
    const exceeded = await move(reserve.id, 'deposit', 30_001).expect(422);
    expect(errorCode(exceeded)).toBe('AMOUNT_EXCEEDS_AVAILABLE');
    await move(reserve.id, 'deposit', 30_000).expect(200);

    const tooMuch = await move(reserve.id, 'withdraw', 30_001).expect(422);
    expect(errorCode(tooMuch)).toBe('AMOUNT_EXCEEDS_SAVED');
    expect((await get(reserve.id)).savedCents).toBe(30_000);
    await move(reserve.id, 'withdraw', 0).expect(400);
  });

  it('depósitos simultâneos em cofrinhos da mesma conta não guardam o mesmo dinheiro', async () => {
    const { create, move, getAccount } = await setup();
    const banks = await Promise.all(['A', 'B', 'C', 'D'].map((name) => create({ name })));
    const results = await Promise.all(banks.map((bank) => move(bank.id, 'deposit', 40_000)));
    expect(results.map((result) => result.status).sort()).toEqual([200, 200, 422, 422]);
    expect((await getAccount()).availableCents).toBe(20_000);
  });

  it('despesa pode usar o dinheiro guardado: o disponível fica negativo, sem bloquear', async () => {
    const { api, account, create, move, getAccount } = await setup();
    const bank = await create();
    await move(bank.id, 'deposit', 80_000).expect(200);
    const categories = (await api.get('/api/v1/categories').expect(200)).body as Category[];
    await api
      .post('/api/v1/transactions')
      .send({
        type: 'expense',
        description: 'Conserto',
        amountCents: 50_000,
        categoryId: categories.find((item) => item.type === 'expense')?.id,
        accountId: account.id,
        date: today(),
        dueDate: today(),
        settledOn: today(),
      })
      .expect(201);
    expect(await getAccount()).toMatchObject({ balanceCents: 50_000, availableCents: -30_000 });
    expect(errorCode(await move(bank.id, 'deposit', 1).expect(422))).toBe(
      'AMOUNT_EXCEEDS_AVAILABLE',
    );
    await move(bank.id, 'withdraw', 30_000).expect(200);
    expect((await getAccount()).availableCents).toBe(0);
  });

  it('encerrar devolve o guardado, preserva as movimentações e pode ser desfeito', async () => {
    const { api, create, move, getAccount, post } = await setup();
    const bank = await create();
    await move(bank.id, 'deposit', 25_000).expect(200);
    const closed = (await api.post(`/api/v1/piggy-banks/${bank.id}/close`).expect(200))
      .body as PiggyBankDetail;
    expect(closed).toMatchObject({ closed: true, savedCents: 0 });
    expect(closed.entries.map((entry) => entry.amountCents)).toEqual([-25_000, 25_000]);
    expect((await getAccount()).availableCents).toBe(100_000);
    await move(bank.id, 'deposit', 100).expect(409);
    await api.post(`/api/v1/piggy-banks/${bank.id}/close`).expect(409);

    // O nome fica livre; reabrir com outro cofrinho aberto de mesmo nome é recusado.
    const other = (await post().expect(201)).body as PiggyBankDetail;
    const conflict = await api.post(`/api/v1/piggy-banks/${bank.id}/reopen`).expect(409);
    expect(errorCode(conflict)).toBe('NAME_IN_USE');
    await api.delete(`/api/v1/piggy-banks/${other.id}`).expect(204);
    await api.post(`/api/v1/piggy-banks/${bank.id}/reopen`).expect(200);

    const history = (await api.get(`/api/v1/piggy-banks/${bank.id}/history`).expect(200))
      .body as HistoryEvent[];
    expect(history.map((event) => event.action)).toEqual([
      'piggy_bank_reopened',
      'piggy_bank_closed',
      'created',
    ]);
    expect(history[1]?.summary).toMatch(/250,00 de volta/);
  });

  it('edita com versão e histórico; nome é único por conta, sem diferenciar maiúsculas', async () => {
    const { api, createAccount, create, post } = await setup();
    const bank = await create();
    expect(errorCode(await post({ name: 'VIAGEM' }).expect(409))).toBe('NAME_IN_USE');
    const savings = await createAccount('Poupança', 0);
    await post({ accountId: savings.id }).expect(201);

    const body = { name: 'Férias', targetCents: 50_000, color: 'pink', icon: 'plane' };
    const edited = (
      await api
        .patch(`/api/v1/piggy-banks/${bank.id}`)
        .send({ ...body, version: bank.version })
        .expect(200)
    ).body as PiggyBankDetail;
    expect(edited).toMatchObject({ name: 'Férias', targetCents: 50_000, missingCents: 50_000 });
    const stale = await api
      .patch(`/api/v1/piggy-banks/${bank.id}`)
      .send({ ...body, version: bank.version })
      .expect(409);
    expect(errorCode(stale)).toBe('VERSION_CONFLICT');
    const history = (await api.get(`/api/v1/piggy-banks/${bank.id}/history`).expect(200))
      .body as HistoryEvent[];
    expect(history[0]?.summary).toMatch(/nome alterado; cor alterada; objetivo: — → R\$\s500,00/);
  });

  it('cofrinho usado não é excluído, nem a conta dele; sem uso, a conta leva o cofrinho junto', async () => {
    const { api, account, createAccount, create, move } = await setup();
    const bank = await create();
    await move(bank.id, 'deposit', 100).expect(200);
    await move(bank.id, 'withdraw', 100).expect(200);
    const used = await api.delete(`/api/v1/piggy-banks/${bank.id}`).expect(409);
    expect(errorCode(used)).toBe('PIGGY_BANK_HAS_ENTRIES');
    const inUse = await api.delete(`/api/v1/accounts/${account.id}`).expect(409);
    expect(errorCode(inUse)).toBe('ACCOUNT_HAS_MOVEMENTS');

    const empty = await createAccount('Vazia', 0);
    const unused = await create({ accountId: empty.id });
    await api.delete(`/api/v1/accounts/${empty.id}`).expect(204);
    await api.get(`/api/v1/piggy-banks/${unused.id}`).expect(404);
  });

  it('conta arquivada não recebe cofrinho nem depósito, mas permite resgatar e encerrar', async () => {
    const { api, account, create, move, post } = await setup();
    const bank = await create();
    await move(bank.id, 'deposit', 10_000).expect(200);
    await api.post(`/api/v1/accounts/${account.id}/archive`).expect(200);
    expect(errorCode(await post({ name: 'Outro' }).expect(422))).toBe('ACCOUNT_ARCHIVED');
    expect(errorCode(await move(bank.id, 'deposit', 1).expect(422))).toBe('ACCOUNT_ARCHIVED');
    await move(bank.id, 'withdraw', 4_000).expect(200);
    await api.post(`/api/v1/piggy-banks/${bank.id}/close`).expect(200);
  });

  it('movimentações são imutáveis no banco', async () => {
    const { create, move } = await setup();
    const bank = await create();
    await move(bank.id, 'deposit', 500).expect(200);
    await expect(
      db.query('UPDATE piggy_bank_entries SET amount_cents = 1 WHERE piggy_bank_id = $1', [
        bank.id,
      ]),
    ).rejects.toThrow(/append-only/);
  });

  it('CT003: cofrinho e conta de outro usuário → 404 em todos os endpoints', async () => {
    const owner = await setup();
    const bank = await owner.create();
    const { api, post } = await setup();
    const url = `/api/v1/piggy-banks/${bank.id}`;
    const responses = await Promise.all([
      api.get(url),
      api
        .patch(url)
        .send({ name: 'X', targetCents: null, color: 'sky', icon: 'plane', version: 1 }),
      api.post(`${url}/deposit`).send({ amountCents: 1 }),
      api.post(`${url}/withdraw`).send({ amountCents: 1 }),
      api.post(`${url}/close`),
      api.post(`${url}/reopen`),
      api.get(`${url}/history`),
      api.delete(url),
      api.get(`/api/v1/piggy-banks?accountId=${owner.account.id}`),
      api.get(`/api/v1/piggy-banks/${MISSING}`),
      post({ accountId: owner.account.id }),
    ]);
    expect(responses.map((response) => response.status)).toEqual(responses.map(() => 404));
    expect((await api.get('/api/v1/piggy-banks').expect(200)).body as PiggyBank[]).toEqual([]);
    expect((await owner.get(bank.id)).name).toBe('Viagem');
  });
});
