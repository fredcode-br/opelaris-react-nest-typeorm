import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  type Account,
  addDays,
  type Card,
  type Category,
  DEFAULT_TIMEZONE,
  formatBRL,
  type HistoryEvent,
  type PersonDetail,
  type PersonList,
  type PurchaseDetail,
  type RecurrenceDetail,
  todayInTimezone,
  type TransactionDetail,
} from '@opelaris/shared';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_CONFIG } from '../src/config/app-config.module.js';
import type { AppConfig } from '../src/config/env.js';
import { RemindersService } from '../src/modules/finance/reminders.service.js';
import {
  WhatsAppRejectedError,
  WhatsAppService,
} from '../src/modules/whatsapp/whatsapp.service.js';
import { authed, count, errorCode, PASSWORD, registerUser } from './support/auth-helpers.js';
import { createTestApp } from './support/create-test-app.js';

const today = () => todayInTimezone(DEFAULT_TIMEZONE);
const inDays = (days: number) => addDays(today(), days);
const dayOf = (date: string) => Number(date.slice(8));
const br = (date: string) => date.split('-').reverse().join('/');
/** Meio-dia em Brasília: dentro do horário de envio. */
const NOON = new Date('2026-06-10T15:00:00Z');
const MISSING = '00000000-0000-4000-8000-000000000000';

describe('Pessoas e lembretes pelo WhatsApp (Q-31, integração com PostgreSQL)', () => {
  let app: NestExpressApplication;
  let config: AppConfig;
  let whatsapp: WhatsAppService;
  let reminders: RemindersService;

  beforeAll(async () => {
    app = await createTestApp();
    config = app.get<AppConfig>(APP_CONFIG);
    config.whatsapp.transport = 'memory';
    whatsapp = app.get(WhatsAppService);
    reminders = app.get(RemindersService);
  });

  beforeEach(() => {
    config.whatsapp.allowedEmails = [];
    whatsapp.sent.length = 0;
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  async function setup({ allowed = true } = {}) {
    const user = await registerUser(app, { fullName: 'Fred Teste' });
    if (allowed) config.whatsapp.allowedEmails.push(user.email);
    const api = authed(app, user.accessToken);
    const categories = (await api.get('/api/v1/categories').expect(200)).body as Category[];
    const category = (type: 'income' | 'expense') =>
      categories.find((item) => item.type === type)?.id ?? '';
    const account = (
      await api
        .post('/api/v1/accounts')
        .send({
          name: 'Conta',
          type: 'checking',
          initialBalanceCents: 500_000,
          initialBalanceDate: inDays(-60),
          color: 'blue',
          icon: 'landmark',
        })
        .expect(201)
    ).body as Account;
    const createPerson = async (body: Record<string, unknown> = {}) =>
      (
        await api
          .post('/api/v1/people')
          .send({ name: 'Ana', phone: '(11) 98765-4321', ...body })
          .expect(201)
      ).body as PersonDetail;
    const person = async (id: string) =>
      (await api.get(`/api/v1/people/${id}`).expect(200)).body as PersonDetail;
    const transactionBody = (body: Record<string, unknown> = {}) => ({
      type: 'income',
      description: 'Empréstimo',
      amountCents: 10_000,
      categoryId: category((body.type as 'income' | undefined) ?? 'income'),
      accountId: account.id,
      date: today(),
      dueDate: inDays(2),
      ...body,
    });
    const createTransaction = async (body: Record<string, unknown> = {}) =>
      (await api.post('/api/v1/transactions').send(transactionBody(body)).expect(201))
        .body as TransactionDetail;
    /** Fecha amanhã e vence em 3 dias: compras de hoje já entram na janela do lembrete. */
    const createCard = async () =>
      (
        await api
          .post('/api/v1/cards')
          .send({
            name: 'Cartão',
            brand: 'visa',
            limitCents: 1_000_000,
            closingDay: dayOf(inDays(1)),
            dueDay: dayOf(inDays(3)),
            color: 'violet',
            icon: 'credit-card',
          })
          .expect(201)
      ).body as Card;
    const purchaseBody = (cardId: string, body: Record<string, unknown> = {}) => ({
      cardId,
      description: 'Geladeira',
      totalCents: 30_000,
      date: today(),
      installments: 3,
      categoryId: category('expense'),
      ...body,
    });
    const createPurchase = async (cardId: string, body: Record<string, unknown> = {}) =>
      (await api.post('/api/v1/purchases').send(purchaseBody(cardId, body)).expect(201))
        .body as PurchaseDetail;
    return {
      user,
      api,
      account,
      category,
      createPerson,
      person,
      transactionBody,
      createTransaction,
      createCard,
      purchaseBody,
      createPurchase,
    };
  }

  it('cadastra, valida, edita com versão e não repete nome', async () => {
    const { api, createPerson } = await setup();
    const ana = await createPerson();
    expect(ana).toMatchObject({
      phone: '+5511987654321',
      remindersEnabled: true,
      openCents: 0,
      openItems: [],
      reminders: [],
    });
    await api.post('/api/v1/people').send({ name: 'Beto', phone: '123' }).expect(400);
    const repeated = await api
      .post('/api/v1/people')
      .send({ name: 'ana', phone: '11987654321' })
      .expect(409);
    expect(errorCode(repeated)).toBe('NAME_IN_USE');

    const edit = { name: 'Ana Lima', phone: '11 3265-4321', version: ana.version };
    const edited = (await api.patch(`/api/v1/people/${ana.id}`).send(edit).expect(200))
      .body as PersonDetail;
    expect(edited).toMatchObject({ name: 'Ana Lima', phone: '+551132654321' });
    expect(errorCode(await api.patch(`/api/v1/people/${ana.id}`).send(edit).expect(409))).toBe(
      'VERSION_CONFLICT',
    );
    const list = (await api.get('/api/v1/people').expect(200)).body as PersonList;
    expect(list.reminders).toEqual({ active: true, daysBefore: 3 });
  });

  it('isola por ambiente: nem ver, nem alterar, nem atribuir pessoa de outro usuário', async () => {
    const owner = await setup();
    const ana = await owner.createPerson();
    const other = await setup({ allowed: false });
    await other.api.get(`/api/v1/people/${ana.id}`).expect(404);
    await other.api
      .patch(`/api/v1/people/${ana.id}`)
      .send({ name: 'X', phone: '11987654321', version: 1 })
      .expect(404);
    await other.api.delete(`/api/v1/people/${ana.id}`).expect(404);
    const list = (await other.api.get('/api/v1/people').expect(200)).body as PersonList;
    expect(list).toMatchObject({ items: [], reminders: { active: false } });

    const card = await other.createCard();
    for (const personId of [ana.id, MISSING]) {
      await other.api
        .post('/api/v1/transactions')
        .send(other.transactionBody({ personId }))
        .expect(422);
      await other.api
        .post('/api/v1/purchases')
        .send(other.purchaseBody(card.id, { personId }))
        .expect(422);
      await other.api
        .post('/api/v1/recurrences')
        .send({
          cardId: card.id,
          description: 'Streaming',
          amountCents: 1_000,
          categoryId: other.category('expense'),
          frequency: 'monthly',
          startDate: inDays(1),
          personId,
        })
        .expect(422);
    }
    const own = await other.createTransaction();
    await other.api
      .put(`/api/v1/transactions/${own.id}`)
      .send({ ...other.transactionBody({ personId: ana.id }), version: own.version })
      .expect(422);
  });

  it('atribui e troca a pessoa em lançamento e em compra já faturada', async () => {
    const { api, createPerson, createTransaction, transactionBody, createCard, purchaseBody } =
      await setup();
    const ana = await createPerson();
    const transaction = await createTransaction({ personId: ana.id });
    expect(transaction.person).toEqual({ id: ana.id, name: 'Ana' });
    const cleared = (
      await api
        .put(`/api/v1/transactions/${transaction.id}`)
        .send({ ...transactionBody({ personId: null }), version: transaction.version })
        .expect(200)
    ).body as TransactionDetail;
    expect(cleared.person).toBeNull();
    const history = (await api.get(`/api/v1/transactions/${transaction.id}/history`).expect(200))
      .body as HistoryEvent[];
    expect(history[0]?.summary).toBe('Alterado — pessoa alterada.');

    const card = await createCard();
    const old = purchaseBody(card.id, { date: inDays(-45) });
    const purchase = (await api.post('/api/v1/purchases').send(old).expect(201))
      .body as PurchaseDetail;
    expect(purchase).toMatchObject({ locked: true, person: null });
    const assigned = (
      await api
        .put(`/api/v1/purchases/${purchase.id}`)
        .send({ ...old, personId: ana.id, version: purchase.version })
        .expect(200)
    ).body as PurchaseDetail;
    expect(assigned.person).toEqual({ id: ana.id, name: 'Ana' });
  });

  it('envia uma mensagem por vencimento, somando conta e cartão, e nunca repete', async () => {
    const { createPerson, person, createTransaction, createCard, createPurchase } = await setup();
    const ana = await createPerson();
    const card = await createCard();
    await createPurchase(card.id, { personId: ana.id });
    await createPurchase(card.id, { description: 'Sem pessoa' });
    await createTransaction({ personId: ana.id, dueDate: inDays(3), description: 'Aluguel' });
    await createTransaction({ personId: ana.id, dueDate: inDays(4), description: 'Longe' });
    await createTransaction({ personId: ana.id, dueDate: inDays(-1), description: 'Atrasada' });

    await reminders.run(NOON);
    expect(whatsapp.sent).toEqual([
      {
        to: '+5511987654321',
        params: [
          'Ana',
          'Fred Teste',
          formatBRL(20_000).replace(/\s/g, ' '),
          br(inDays(3)),
          'Aluguel, Geladeira (1/3)',
        ],
      },
    ]);
    await reminders.run(NOON);
    expect(whatsapp.sent).toHaveLength(1);

    const detail = await person(ana.id);
    expect(detail.openCents).toBe(30_000 + 3 * 10_000);
    expect(detail.reminders).toMatchObject([
      { status: 'sent', amountCents: 20_000, dueDate: inDays(3) },
    ]);

    // Algo novo no mesmo vencimento gera lembrete só do que é novo.
    await createTransaction({ personId: ana.id, dueDate: inDays(3), description: 'Nova' });
    await reminders.run(NOON);
    expect(whatsapp.sent).toHaveLength(2);
    expect(whatsapp.sent[1]?.params[4]).toBe('Nova');
  });

  it('usa o valor que falta e ignora quitados, cancelados e faturas pagas', async () => {
    const { api, account, createPerson, person, createTransaction, createCard, createPurchase } =
      await setup();
    const ana = await createPerson();
    const partial = await createTransaction({ personId: ana.id });
    await api
      .post(`/api/v1/transactions/${partial.id}/settlements`)
      .send({ amountCents: 4_000, settledOn: today() })
      .expect(201);
    await createTransaction({ personId: ana.id, settledOn: today() });
    const canceled = await createTransaction({ personId: ana.id });
    await api.post(`/api/v1/transactions/${canceled.id}/cancel`).expect(200);

    const card = await createCard();
    const purchase = await createPurchase(card.id, { personId: ana.id, installments: 1 });
    await api
      .post(`/api/v1/invoices/${purchase.installments[0]?.invoiceId}/payments`)
      .send({ accountId: account.id, amountCents: 30_000, paidOn: today() })
      .expect(201);

    expect((await person(ana.id)).openItems).toMatchObject([
      { sourceId: partial.id, amountCents: 6_000 },
    ]);
    await reminders.run(NOON);
    expect(whatsapp.sent.map((item) => item.params[2])).toEqual([
      formatBRL(6_000).replace(/\s/g, ' '),
    ]);
  });

  it('estorno parcial no cartão desconta do lembrete; compra cancelada não cobra', async () => {
    const { api, createPerson, person, createCard, createPurchase } = await setup();
    const ana = await createPerson();
    const card = await createCard();
    const purchase = await createPurchase(card.id, { personId: ana.id, installments: 1 });
    await api
      .post(`/api/v1/purchases/${purchase.id}/refunds`)
      .send({ amountCents: 12_000 })
      .expect(200);
    const canceled = await createPurchase(card.id, { personId: ana.id });
    await api.post(`/api/v1/purchases/${canceled.id}/cancel`).expect(200);
    expect((await person(ana.id)).openCents).toBe(18_000);
    await reminders.run(NOON);
    expect(whatsapp.sent.map((item) => item.params[2])).toEqual([
      formatBRL(18_000).replace(/\s/g, ' '),
    ]);
  });

  it('assinatura: cada cobrança lançada herda a pessoa, mesmo sem ninguém abrir o app', async () => {
    const { api, category, createPerson, createCard } = await setup();
    const ana = await createPerson();
    const card = await createCard();
    const recurrence = (
      await api
        .post('/api/v1/recurrences')
        .send({
          cardId: card.id,
          description: 'Streaming',
          amountCents: 2_990,
          categoryId: category('expense'),
          frequency: 'monthly',
          startDate: inDays(1),
          personId: ana.id,
        })
        .expect(201)
    ).body as RecurrenceDetail;
    expect(recurrence.person).toEqual({ id: ana.id, name: 'Ana' });
    // Simula a chegada da data, sem nenhuma requisição do usuário depois.
    await app
      .get(DataSource)
      .query('UPDATE recurrences SET next_date = $1, anchor_date = $1 WHERE id = $2', [
        today(),
        recurrence.id,
      ]);
    await reminders.run(NOON);
    expect(whatsapp.sent.map((item) => item.params[4])).toEqual(['Streaming']);
  });

  it('não envia fora do horário, com lembrete desligado, nem para conta não liberada', async () => {
    const allowed = await setup();
    const ana = await allowed.createPerson();
    const beto = await allowed.createPerson({ name: 'Beto', remindersEnabled: false });
    await allowed.createTransaction({ personId: beto.id });
    const blocked = await setup({ allowed: false });
    await blocked.createTransaction({ personId: (await blocked.createPerson()).id });
    await reminders.run(NOON);
    expect(whatsapp.sent).toEqual([]);

    await allowed.createTransaction({ personId: ana.id });
    await reminders.run(new Date('2026-06-10T11:59:00Z')); // 8h59
    await reminders.run(new Date('2026-06-10T23:00:00Z')); // 20h
    expect(whatsapp.sent).toEqual([]);
    await reminders.run(new Date('2026-06-10T12:00:00Z')); // 9h
    expect(whatsapp.sent).toHaveLength(1);
  });

  it('demonstração nunca envia, mesmo com o e-mail liberado', async () => {
    const { user, createPerson, createTransaction } = await setup();
    await createTransaction({ personId: (await createPerson()).id });
    await app
      .get(DataSource)
      .query(
        "UPDATE users SET is_demo = true, demo_expires_at = now() + interval '1 day' WHERE email = $1",
        [user.email],
      );
    await reminders.run(NOON);
    expect(whatsapp.sent).toEqual([]);
  });

  it('recusa é tentada até 3 vezes no dia; sem resposta não repete', async () => {
    const { createPerson, person, createTransaction } = await setup();
    const ana = await createPerson();
    await createTransaction({ personId: ana.id });
    const send = vi
      .spyOn(whatsapp, 'send')
      .mockRejectedValue(new WhatsAppRejectedError('recusado'));
    for (let i = 0; i < 5; i += 1) await reminders.run(NOON);
    expect(send).toHaveBeenCalledTimes(3);
    expect((await person(ana.id)).reminders.map((item) => item.status)).toEqual([
      'failed',
      'failed',
      'failed',
    ]);

    const beto = await createPerson({ name: 'Beto' });
    await createTransaction({ personId: beto.id });
    send.mockClear().mockRejectedValue(new Error('tempo esgotado'));
    await reminders.run(NOON);
    await reminders.run(NOON);
    expect(send).toHaveBeenCalledTimes(1);
    expect((await person(beto.id)).reminders).toMatchObject([{ status: 'unconfirmed' }]);
  });

  it('excluir a pessoa apaga telefone e lembretes e mantém as movimentações', async () => {
    const { api, createPerson, createTransaction, createCard, createPurchase } = await setup();
    const ana = await createPerson();
    const transaction = await createTransaction({ personId: ana.id });
    const purchase = await createPurchase((await createCard()).id, { personId: ana.id });
    await reminders.run(NOON);
    await api.delete(`/api/v1/people/${ana.id}`).expect(204);
    await api.get(`/api/v1/people/${ana.id}`).expect(404);
    expect(
      (await api.get(`/api/v1/transactions/${transaction.id}`).expect(200)).body,
    ).toMatchObject({ person: null, amountCents: 10_000 });
    expect((await api.get(`/api/v1/purchases/${purchase.id}`).expect(200)).body).toMatchObject({
      person: null,
    });
    const left = 'SELECT COUNT(*)::int AS n FROM whatsapp_reminders WHERE person_id = $1';
    expect(await count(app, left, [ana.id])).toBe(0);

    // Excluir a conta apaga tudo, também com pessoas atribuídas e lembretes enviados.
    const beto = await createPerson({ name: 'Beto' });
    await createTransaction({ personId: beto.id });
    await reminders.run(NOON);
    expect(await count(app, left, [beto.id])).toBe(1);
    await api
      .delete('/api/v1/users/me')
      .send({ currentPassword: PASSWORD, confirmation: 'EXCLUIR' })
      .expect(204);
    expect(await count(app, 'SELECT COUNT(*)::int AS n FROM people WHERE id = $1', [beto.id])).toBe(
      0,
    );
    expect(await count(app, left, [beto.id])).toBe(0);
  });
});
