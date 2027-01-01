import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  addDays,
  type Account,
  type Card,
  type Category,
  DEFAULT_TIMEZONE,
  type Forecast,
  type HistoryEvent,
  invoiceForDate,
  occurrenceDate,
  type PurchaseDetail,
  type PurchaseList,
  type Recurrence,
  type RecurrenceDetail,
  todayInTimezone,
} from '@opelaris/shared';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RecurrencesService } from '../src/modules/finance/recurrences.service.js';
import { authed, errorCode, registerUser } from './support/auth-helpers.js';
import { createTestApp } from './support/create-test-app.js';

const today = () => todayInTimezone(DEFAULT_TIMEZONE);

describe('Compras recorrentes no cartão (LR010, integração com PostgreSQL)', () => {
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
    const category = (name: string) => {
      const found = categories
        .flatMap((root) => [root, ...root.children])
        .find((item) => item.name === name);
      if (!found) throw new Error(`Categoria ${name} ausente`);
      return found;
    };
    const createCard = async (overrides: Record<string, unknown> = {}) =>
      (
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
            ...overrides,
          })
          .expect(201)
      ).body as Card;
    const card = await createCard();
    const body = (overrides: Record<string, unknown> = {}) => ({
      cardId: card.id,
      description: 'Streaming',
      amountCents: 3_990,
      categoryId: category('Telefonia').id,
      frequency: 'monthly',
      startDate: today(),
      ...overrides,
    });
    const create = async (overrides: Record<string, unknown> = {}) =>
      (await api.post('/api/v1/recurrences').send(body(overrides)).expect(201))
        .body as RecurrenceDetail;
    const get = async (id: string) =>
      (await api.get(`/api/v1/recurrences/${id}`).expect(200)).body as RecurrenceDetail;
    const purchases = async () =>
      ((await api.get('/api/v1/purchases').expect(200)).body as PurchaseList).items;
    const cardNow = async () =>
      (await api.get(`/api/v1/cards/${card.id}`).expect(200)).body as Card;
    const actor = async () => {
      const [row]: { workspace_id: string }[] = await app
        .get(DataSource)
        .query('SELECT workspace_id FROM credit_cards WHERE id = $1', [card.id]);
      return { workspaceId: row?.workspace_id ?? '', userId: user.user.id };
    };
    /** Simula a passagem do tempo: a série inteira volta `days` dias. */
    const goBack = (id: string, days: number) =>
      app.get(DataSource).query(
        `UPDATE recurrences SET start_date = start_date - $2::int, anchor_date = anchor_date - $2::int,
                next_date = next_date - $2::int WHERE id = $1`,
        [id, days],
      );
    return {
      api,
      token: user.accessToken,
      card,
      category,
      createCard,
      body,
      create,
      get,
      purchases,
      cardNow,
      actor,
      goBack,
    };
  }

  it('lança na data, ocupa o limite só então e mostra o vínculo (RF095, RF098, RF101)', async () => {
    const { api, card, create, purchases, cardNow } = await setup();
    const created = await create();
    expect(created).toMatchObject({
      status: 'active',
      launchedCount: 1,
      nextDate: occurrenceDate(today(), 'monthly', 1),
    });
    const [purchase] = await purchases();
    expect(purchase).toMatchObject({
      recurrenceId: created.id,
      totalCents: 3_990,
      date: today(),
      installmentsCount: 1,
    });
    const detail = (await api.get(`/api/v1/purchases/${purchase?.id ?? ''}`).expect(200))
      .body as PurchaseDetail;
    expect(detail.installments[0]?.dueDate).toBe(
      invoiceForDate([{ closingDay: 10, dueDay: 17, appliesAfter: null }], today()).dueDate,
    );
    expect(created.purchases).toEqual([
      { id: purchase?.id, date: today(), totalCents: 3_990, status: 'active' },
    ]);
    expect((await cardNow()).usedCents).toBe(3_990);

    // Futura: nada lançado nem limite ocupado.
    const future = await create({ description: 'Curso', startDate: addDays(today(), 3) });
    expect(future).toMatchObject({ launchedCount: 0, nextDate: addDays(today(), 3) });
    expect((await cardNow()).usedCents).toBe(3_990);
    const other = (await api.get(`/api/v1/recurrences?cardId=${card.id}`).expect(200))
      .body as Recurrence[];
    expect(other.map((item) => item.description)).toEqual(['Curso', 'Streaming']);
  });

  it('US010 / RN012: gerar duas vezes, até ao mesmo tempo, não duplica', async () => {
    const { create, get, goBack, actor, purchases } = await setup();
    const created = await create({ startDate: addDays(today(), 1), frequency: 'weekly' });
    await goBack(created.id, 15); // Cobranças há 14, há 7 dias e hoje.
    const service = app.get(RecurrencesService);
    const who = await actor();
    await Promise.all([1, 2, 3].map(() => service.launchWorkspace(who)));
    await service.launchWorkspace(who);
    expect((await purchases()).map((item) => item.date)).toEqual([
      today(),
      addDays(today(), -7),
      addDays(today(), -14),
    ]);
    expect(await get(created.id)).toMatchObject({
      launchedCount: 3,
      nextDate: addDays(today(), 7),
    });
  });

  it('a primeira requisição do dia lança o que venceu, sem agendador', async () => {
    // Outra instância da API: ainda não verificou este ambiente hoje.
    const { token, create, goBack } = await setup();
    const created = await create({ startDate: addDays(today(), 1), frequency: 'daily' });
    await goBack(created.id, 1);
    const fresh = await createTestApp();
    try {
      const list = await authed(fresh, token).get('/api/v1/purchases').expect(200);
      expect((list.body as PurchaseList).total).toBe(1);
    } finally {
      await fresh.close();
    }
  });

  it('Q-18: cadastrada com início antigo, o que já venceu conta como pago fora', async () => {
    const { create, purchases, cardNow } = await setup();
    const created = await create({ startDate: addDays(today(), -120) });
    const items = await purchases();
    expect(items).toHaveLength(created.launchedCount);
    const segments = [{ closingDay: 10, dueDay: 17, appliesAfter: null }];
    for (const item of items) {
      const past = invoiceForDate(segments, item.date).dueDate < today();
      expect(item.paidOutsideCount).toBe(past ? 1 : 0);
    }
    expect((await cardNow()).overdueInvoices).toBe(0);
  });

  it('RF097: termina na quantidade ou na data', async () => {
    const { api, body, create } = await setup();
    const byCount = await create({
      startDate: addDays(today(), -2),
      frequency: 'daily',
      maxOccurrences: 2,
    });
    expect(byCount).toMatchObject({ status: 'ended', launchedCount: 2, nextDate: null });
    const byDate = await create({
      startDate: addDays(today(), -1),
      frequency: 'daily',
      endDate: addDays(today(), 1),
    });
    expect(byDate).toMatchObject({
      status: 'active',
      launchedCount: 2,
      nextDate: addDays(today(), 1),
    });
    await api
      .post('/api/v1/recurrences')
      .send(body({ endDate: addDays(today(), 5), maxOccurrences: 3 }))
      .expect(400);
    const old = await api
      .post('/api/v1/recurrences')
      .send(body({ startDate: addDays(today(), -400) }))
      .expect(422);
    expect(errorCode(old)).toBe('DATE_TOO_OLD');
  });

  it('RF099: editar muda só as próximas; a compra lançada se edita sozinha', async () => {
    const { api, body, create, get, purchases, createCard } = await setup();
    const created = await create();
    const { startDate: _start, ...fields } = body({ amountCents: 4_990 });
    const other = await createCard({ name: 'Outro' });
    const updated = (
      await api
        .put(`/api/v1/recurrences/${created.id}`)
        .send({
          ...fields,
          cardId: other.id,
          nextDate: created.nextDate,
          version: created.version,
        })
        .expect(200)
    ).body as RecurrenceDetail;
    expect(updated).toMatchObject({ amountCents: 4_990, card: { id: other.id } });
    expect(updated.nextDate).toBe(created.nextDate);
    const [launched] = await purchases();
    expect(launched?.totalCents).toBe(3_990);

    // Individual: a compra muda, a recorrência não, e a data original não volta a ser lançada.
    await api
      .put(`/api/v1/purchases/${launched?.id ?? ''}`)
      .send({
        cardId: launched?.card.id,
        description: 'Streaming (promoção)',
        totalCents: 1_000,
        date: launched?.date,
        installments: 1,
        categoryId: launched?.category.id,
        version: launched?.version,
      })
      .expect(200);
    expect((await get(created.id)).amountCents).toBe(4_990);

    const stale = await api
      .put(`/api/v1/recurrences/${created.id}`)
      .send({ ...fields, nextDate: created.nextDate, version: created.version })
      .expect(409);
    expect(errorCode(stale)).toBe('VERSION_CONFLICT');
    // Hoje já foi lançada: a próxima não pode voltar para hoje.
    const again = await api
      .put(`/api/v1/recurrences/${created.id}`)
      .send({ ...fields, nextDate: today(), version: updated.version })
      .expect(422);
    expect(errorCode(again)).toBe('DATE_INVALID');
    const moved = (
      await api
        .put(`/api/v1/recurrences/${created.id}`)
        .send({
          ...fields,
          frequency: 'annual',
          nextDate: addDays(today(), 10),
          version: updated.version,
        })
        .expect(200)
    ).body as RecurrenceDetail;
    expect(moved).toMatchObject({ frequency: 'annual', nextDate: addDays(today(), 10) });
    const history = (await api.get(`/api/v1/recurrences/${created.id}/history`).expect(200))
      .body as HistoryEvent[];
    expect(history[0]?.summary).toContain('próxima data');
  });

  it('RF100: pausa não lança nem acumula; encerrar preserva as compras', async () => {
    const { api, create, get, goBack, actor, purchases } = await setup();
    const created = await create({ startDate: addDays(today(), 1), frequency: 'weekly' });
    const action = async (name: string, status = 200) =>
      (await api.post(`/api/v1/recurrences/${created.id}/${name}`).expect(status))
        .body as RecurrenceDetail;
    await action('pause');
    await goBack(created.id, 10); // Teria cobrado há 9 e há 2 dias.
    await app.get(RecurrencesService).launchWorkspace(await actor());
    expect(await purchases()).toHaveLength(0);
    expect((await get(created.id)).nextDate).toBe(addDays(today(), 5));

    expect(await action('resume')).toMatchObject({
      status: 'active',
      launchedCount: 0,
      nextDate: addDays(today(), 5),
    });
    await create({ description: 'Hoje' });
    expect(await action('end')).toMatchObject({ status: 'ended', nextDate: null });
    await action('resume', 409);
    expect(await purchases()).toHaveLength(1);
    const ended = (await api.get('/api/v1/recurrences?status=ended').expect(200))
      .body as Recurrence[];
    expect(ended.map((item) => item.id)).toEqual([created.id]);
  });

  it('acima do limite pede confirmação ao cadastrar', async () => {
    const { api, body } = await setup();
    const over = await api
      .post('/api/v1/recurrences')
      .send(body({ amountCents: 100_001 }))
      .expect(422);
    expect(errorCode(over)).toBe('LIMIT_EXCEEDED');
    expect((await api.get('/api/v1/recurrences').expect(200)).body).toEqual([]);
    await api
      .post('/api/v1/recurrences')
      .send(body({ amountCents: 100_001, confirmOverLimit: true }))
      .expect(201);
  });

  it('RF102: a previsão soma as próximas cobranças pela fatura, sem duplicar as lançadas', async () => {
    const { api, create } = await setup();
    await api
      .post('/api/v1/accounts')
      .send({
        name: 'Conta',
        type: 'checking',
        initialBalanceCents: 500_000,
        initialBalanceDate: '2026-01-01',
        color: 'blue',
        icon: 'landmark',
      })
      .expect(201)
      .then((response) => response.body as Account);
    await create({ frequency: 'weekly', amountCents: 1_000 });
    const forecast = (await api.get('/api/v1/dashboard/forecast?horizon=90').expect(200))
      .body as Forecast;
    const segments = [{ closingDay: 10, dueDay: 17, appliesAfter: null }];
    const until = addDays(today(), 90);
    const dates = Array.from({ length: 14 }, (_, index) => addDays(today(), 7 * index)).filter(
      (date) => invoiceForDate(segments, date).dueDate <= until,
    );
    const launched = invoiceForDate(segments, today()).dueDate <= until ? 1 : 0;
    expect(forecast.invoicesCents).toBe(dates.length * 1_000);
    expect(forecast.recurringCents).toBe((dates.length - launched) * 1_000);
    expect(forecast.endBalanceCents).toBe(500_000 - dates.length * 1_000);
  });

  it('arquivar o cartão pausa; excluir a categoria leva a recorrência junto', async () => {
    const { api, card, category, create, get } = await setup();
    const created = await create({ startDate: addDays(today(), 5) });
    const source = category('Telefonia');
    const target = category('Lazer');
    await api
      .post(`/api/v1/categories/${source.id}/delete`)
      .send({ reassignToId: target.id })
      .expect(204);
    expect((await get(created.id)).category.id).toBe(target.id);
    const history = (await api.get(`/api/v1/categories/${target.id}/history`).expect(200))
      .body as HistoryEvent[];
    expect(history[0]?.summary).toBe('1 lançamento(s) reclassificado(s).');

    await api.delete(`/api/v1/cards/${card.id}`).expect(409);
    await api.post(`/api/v1/cards/${card.id}/archive`).expect(200);
    expect((await get(created.id)).status).toBe('paused');
    const blocked = await api.post(`/api/v1/recurrences/${created.id}/resume`).expect(422);
    expect(errorCode(blocked)).toBe('CARD_ARCHIVED');
  });

  it('CT003: recorrência de outro usuário não existe para mim', async () => {
    const owner = await setup();
    const created = await owner.create();
    const stranger = await setup();
    await stranger.api.get(`/api/v1/recurrences/${created.id}`).expect(404);
    await stranger.api.post(`/api/v1/recurrences/${created.id}/end`).expect(404);
    await stranger.api.get(`/api/v1/recurrences/${created.id}/history`).expect(404);
    const { startDate: _start, ...fields } = stranger.body();
    await stranger.api
      .put(`/api/v1/recurrences/${created.id}`)
      .send({ ...fields, nextDate: created.nextDate, version: created.version })
      .expect(404);
    // Cartão alheio também não serve para cadastrar.
    await stranger.api
      .post('/api/v1/recurrences')
      .send(stranger.body({ cardId: owner.card.id }))
      .expect(404);
    expect((await stranger.api.get('/api/v1/recurrences').expect(200)).body).toEqual([]);
  });
});
