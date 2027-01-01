import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  addDays,
  type Account,
  type Card,
  type CardSchedule,
  type Category,
  DEFAULT_TIMEZONE,
  installmentInvoices,
  invoiceForDate,
  type InvoiceDetail,
  type InvoiceSummary,
  type PurchaseDetail,
  type Statement,
  todayInTimezone,
  type TransactionList,
} from '@opelaris/shared';
import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { InvoiceAdjustments1799020800000 } from '../src/database/migrations/1799020800000-invoice-adjustments.js';
import { authed, errorCode, registerUser } from './support/auth-helpers.js';
import { createTestApp } from './support/create-test-app.js';

const today = () => todayInTimezone(DEFAULT_TIMEZONE);
const START = '2026-01-01';

/** Data mais recente (até hoje) cujo dia do mês é `day` (day ≤ 28). */
function lastDayOfMonthNumber(day: number): string {
  const now = today();
  const [year, month] = now.split('-').map(Number) as [number, number];
  const candidate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  if (candidate <= now) return candidate;
  const previous = month === 1 ? [year - 1, 12] : [year, month - 1];
  return `${previous[0]}-${String(previous[1]).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

describe('Cartões, faturas e parcelas (integração com PostgreSQL)', () => {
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
      for (const root of categories.filter((item) => item.type === 'expense')) {
        if (root.name === name) return root;
        const child = root.children.find((item) => item.name === name);
        if (child) return child;
      }
      throw new Error(`Categoria ${name} ausente`);
    };
    const createAccount = async (name = 'Conta', initialBalanceCents = 500_000) =>
      (
        await api
          .post('/api/v1/accounts')
          .send({
            name,
            type: 'checking',
            initialBalanceCents,
            initialBalanceDate: START,
            color: 'blue',
            icon: 'landmark',
          })
          .expect(201)
      ).body as Account;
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
    const purchase = (body: Record<string, unknown>) =>
      api.post('/api/v1/purchases').send({
        description: 'Compra',
        date: today(),
        installments: 1,
        categoryId: find('Compras').id,
        ...body,
      });
    const card = async (id: string) =>
      (await api.get(`/api/v1/cards/${id}`).expect(200)).body as Card;
    const invoice = async (id: string) =>
      (await api.get(`/api/v1/invoices/${id}`).expect(200)).body as InvoiceDetail;
    const balance = async (id: string) =>
      ((await api.get(`/api/v1/accounts/${id}`).expect(200)).body as Account).balanceCents;
    return { api, find, createAccount, createCard, purchase, card, invoice, balance };
  }

  describe('cartões (LR007)', () => {
    it('CT010: compra reduz o limite disponível, mas não o saldo; excesso pede confirmação', async () => {
      const { createAccount, createCard, purchase, card, balance } = await setup();
      const account = await createAccount();
      const created = await createCard({ defaultAccountId: account.id });
      expect(created).toMatchObject({
        availableCents: 100_000,
        bestPurchaseDay: 10,
        defaultAccount: { id: account.id },
      });
      expect(created).not.toHaveProperty('number');

      await purchase({ cardId: created.id, totalCents: 30_000 }).expect(201);
      const after = await card(created.id);
      expect(after.usedCents).toBe(30_000);
      expect(after.availableCents).toBe(70_000);
      expect(await balance(account.id)).toBe(500_000);

      const over = await purchase({ cardId: created.id, totalCents: 80_000 }).expect(422);
      expect(errorCode(over)).toBe('LIMIT_EXCEEDED');
      await purchase({ cardId: created.id, totalCents: 80_000, confirmOverLimit: true }).expect(
        201,
      );
      expect((await card(created.id)).availableCents).toBe(-10_000);
    });

    it('RF087: parcelada compromete o valor integral no limite', async () => {
      const { createCard, purchase, card } = await setup();
      const created = await createCard();
      await purchase({ cardId: created.id, totalCents: 60_000, installments: 6 }).expect(201);
      expect((await card(created.id)).usedCents).toBe(60_000);
    });

    it('RF070: exclui só sem histórico; arquivado não recebe compras', async () => {
      const { api, createCard, purchase } = await setup();
      const empty = await createCard({ name: 'Vazio' });
      await api.delete(`/api/v1/cards/${empty.id}`).expect(204);

      const used = await createCard();
      await purchase({ cardId: used.id, totalCents: 1000 }).expect(201);
      expect(errorCode(await api.delete(`/api/v1/cards/${used.id}`).expect(409))).toBe(
        'CARD_HAS_HISTORY',
      );
      await api.post(`/api/v1/cards/${used.id}/archive`).expect(200);
      expect(errorCode(await purchase({ cardId: used.id, totalCents: 1000 }).expect(422))).toBe(
        'CARD_ARCHIVED',
      );
    });

    it('rejeita compra com data futura e nome de cartão duplicado', async () => {
      const { createCard, purchase, api } = await setup();
      const created = await createCard();
      const future = await purchase({
        cardId: created.id,
        totalCents: 1000,
        date: addDays(today(), 1),
      }).expect(422);
      expect(errorCode(future)).toBe('DATE_IN_FUTURE');
      const duplicate = await api
        .post('/api/v1/cards')
        .send({
          name: 'cartão',
          brand: 'elo',
          limitCents: 1000,
          closingDay: 1,
          dueDay: 8,
          color: 'blue',
          icon: 'credit-card',
        })
        .expect(409);
      expect(errorCode(duplicate)).toBe('NAME_IN_USE');
    });
  });

  describe('parcelas e ciclos (LR009, RN022)', () => {
    it('CT012: R$ 100 em 3 parcelas soma R$ 100 e aparece em três ciclos', async () => {
      const { createCard, purchase } = await setup();
      const created = await createCard();
      const detail = (
        await purchase({ cardId: created.id, totalCents: 10_000, installments: 3 }).expect(201)
      ).body as PurchaseDetail;
      expect(detail.installments.map((item) => item.amountCents)).toEqual([3334, 3333, 3333]);
      const expected = installmentInvoices(
        [{ closingDay: 10, dueDay: 17, appliesAfter: null }],
        today(),
        3,
      );
      expect(
        detail.installments.map((item) => ({
          closingDate: item.closingDate,
          dueDate: item.dueDate,
        })),
      ).toEqual(expected);
      expect(new Set(detail.installments.map((item) => item.invoiceId)).size).toBe(3);
      expect(detail.remainingCents).toBe(10_000);
    });

    it('RN022: compra no dia do fechamento vai para a fatura seguinte', async () => {
      const { createCard, purchase } = await setup();
      const created = await createCard({ closingDay: 10, dueDay: 17 });
      const closingDay = lastDayOfMonthNumber(10);
      const onClosing = (
        await purchase({ cardId: created.id, totalCents: 1000, date: closingDay }).expect(201)
      ).body as PurchaseDetail;
      const dayBefore = (
        await purchase({
          cardId: created.id,
          totalCents: 1000,
          date: addDays(closingDay, -1),
        }).expect(201)
      ).body as PurchaseDetail;
      expect(dayBefore.installments[0]?.closingDate).toBe(closingDay);
      expect(onClosing.installments[0]?.closingDate).toBe(
        invoiceForDate([{ closingDay: 10, dueDay: 17, appliesAfter: null }], closingDay)
          .closingDate,
      );
      expect(onClosing.installments[0]?.closingDate).not.toBe(closingDay);
    });

    it('Q-18: parcelas pagas fora do Opelaris ficam fora das faturas e do limite', async () => {
      const { api, createCard, purchase, card } = await setup();
      const created = await createCard();
      const date = addDays(today(), -150);
      const schedule = (
        await api
          .get(`/api/v1/cards/${created.id}/schedule`)
          .query({ date, installments: 10, totalCents: 100_000 })
          .expect(200)
      ).body as CardSchedule;
      const expectedPast = installmentInvoices(
        [{ closingDay: 10, dueDay: 17, appliesAfter: null }],
        date,
        10,
      ).filter((item) => item.dueDate < today()).length;
      expect(schedule.suggestedPaidOutside).toBe(expectedPast);
      expect(schedule.installments.reduce((sum, item) => sum + item.amountCents, 0)).toBe(100_000);

      const paidOutside = schedule.suggestedPaidOutside;
      const detail = (
        await purchase({
          cardId: created.id,
          date,
          totalCents: 100_000,
          installments: 10,
          paidOutsideCount: paidOutside,
        }).expect(201)
      ).body as PurchaseDetail;
      const outside = detail.installments.filter((item) => item.status === 'paid_outside');
      expect(outside.map((item) => item.number)).toEqual(
        Array.from({ length: paidOutside }, (_, index) => index + 1),
      );
      expect(outside.every((item) => item.invoiceId === null)).toBe(true);
      expect(detail.settledCount).toBe(paidOutside);
      expect((await card(created.id)).usedCents).toBe(
        detail.installments
          .filter((item) => item.status !== 'paid_outside')
          .reduce((sum, item) => sum + item.amountCents, 0),
      );
    });
  });

  describe('faturas e pagamentos (LR008)', () => {
    it('CT011: pagamento parcial reduz saldo e obrigação sem criar despesa', async () => {
      const { api, createAccount, createCard, purchase, card, invoice, balance } = await setup();
      const account = await createAccount();
      const created = await createCard();
      await purchase({ cardId: created.id, totalCents: 50_000 }).expect(201);
      const current = (await card(created.id)).currentInvoice;
      expect(current).toMatchObject({ totalCents: 50_000, status: 'open', remainingCents: 50_000 });

      // Pagamento antecipado e parcial (RF078).
      await api
        .post(`/api/v1/invoices/${current.id}/payments`)
        .send({ accountId: account.id, amountCents: 20_000, paidOn: today() })
        .expect(201);
      const paid = await invoice(current.id ?? '');
      expect(paid).toMatchObject({ paidCents: 20_000, remainingCents: 30_000, status: 'partial' });
      expect(await balance(account.id)).toBe(480_000);
      expect((await card(created.id)).usedCents).toBe(30_000);
      // RN005: nenhuma despesa nova.
      expect(
        ((await api.get('/api/v1/transactions').expect(200)).body as TransactionList).total,
      ).toBe(0);
      const statement = (await api.get(`/api/v1/accounts/${account.id}/statement`).expect(200))
        .body as Statement;
      expect(statement.items[0]).toMatchObject({
        kind: 'invoice_payment',
        description: 'Pagamento da fatura Cartão',
        amountCents: -20_000,
        invoiceId: current.id,
      });

      // Q-8: acima do restante é bloqueado.
      const over = await api
        .post(`/api/v1/invoices/${current.id}/payments`)
        .send({ accountId: account.id, amountCents: 30_001, paidOn: today() })
        .expect(422);
      expect(errorCode(over)).toBe('AMOUNT_EXCEEDS_REMAINING');
      // Q-14: data futura não.
      const future = await api
        .post(`/api/v1/invoices/${current.id}/payments`)
        .send({ accountId: account.id, amountCents: 100, paidOn: addDays(today(), 1) })
        .expect(422);
      expect(errorCode(future)).toBe('DATE_IN_FUTURE');

      // RF081: estorno restaura saldo e obrigação.
      const paymentId = paid.payments[0]?.id ?? '';
      const reversed = (
        await api.post(`/api/v1/invoices/${current.id}/payments/${paymentId}/reverse`).expect(200)
      ).body as InvoiceDetail;
      expect(reversed).toMatchObject({ paidCents: 0, remainingCents: 50_000, status: 'open' });
      expect(reversed.payments[0]?.reversed).toBe(true);
      expect(await balance(account.id)).toBe(500_000);
      const history = (await api.get(`/api/v1/invoices/${current.id}/history`).expect(200))
        .body as { action: string }[];
      expect(history.map((item) => item.action)).toEqual([
        'invoice_payment_reversed',
        'invoice_paid',
      ]);
    });

    it('Q-39: antecipa o pagamento de faturas futuras, parcial e total', async () => {
      const { api, createAccount, createCard, purchase, card, invoice, balance } = await setup();
      const account = await createAccount();
      const created = await createCard();
      const detail = (
        await purchase({ cardId: created.id, totalCents: 3000, installments: 3 }).expect(201)
      ).body as PurchaseDetail;
      const list = (await api.get(`/api/v1/cards/${created.id}/invoices`).expect(200))
        .body as InvoiceSummary[];
      expect(list).toHaveLength(3);
      expect(list.map((item) => item.status)).toEqual(['open', 'open', 'open']);
      const last = list[2]?.id ?? '';
      const pay = (amountCents: number) =>
        api
          .post(`/api/v1/invoices/${last}/payments`)
          .send({ accountId: account.id, amountCents, paidOn: today() });

      // Parcial: sai da conta e libera o limite; as outras faturas não mudam.
      const partial = (await pay(400).expect(201)).body as InvoiceDetail;
      expect(partial).toMatchObject({ paidCents: 400, remainingCents: 600, status: 'partial' });
      expect(await balance(account.id)).toBe(499_600);
      expect(await card(created.id)).toMatchObject({
        usedCents: 2600,
        currentInvoice: { remainingCents: 1000, paidCents: 0 },
      });
      expect(errorCode(await pay(601).expect(422))).toBe('AMOUNT_EXCEEDS_REMAINING');

      // A parcela de uma fatura com pagamento não pode mais ir para a atual (RF092).
      const tooMany = await api
        .post(`/api/v1/purchases/${detail.id}/anticipate`)
        .send({ count: 2 })
        .expect(422);
      expect(errorCode(tooMany)).toBe('ANTICIPATE_EXCEEDS');

      // Total: paga o que falta.
      const paid = (await pay(600).expect(201)).body as InvoiceDetail;
      expect(paid).toMatchObject({ paidCents: 1000, remainingCents: 0, status: 'paid' });
      expect(errorCode(await pay(1).expect(422))).toBe('NOTHING_TO_PAY');

      // Compra nova que cai nela vira novo valor a pagar.
      await purchase({ cardId: created.id, totalCents: 300, installments: 3 }).expect(201);
      expect(await invoice(last)).toMatchObject({ remainingCents: 100, status: 'partial' });

      // Estornar devolve o saldo e a obrigação (RF081).
      for (const payment of paid.payments) {
        await api.post(`/api/v1/invoices/${last}/payments/${payment.id}/reverse`).expect(200);
      }
      expect(await invoice(last)).toMatchObject({ remainingCents: 1100, status: 'open' });
      expect(await balance(account.id)).toBe(500_000);
    });

    it('RF080: encargo manual entra no total e pode ser removido', async () => {
      const { api, createCard, purchase, card, find } = await setup();
      const created = await createCard();
      await purchase({ cardId: created.id, totalCents: 10_000 }).expect(201);
      const current = (await card(created.id)).currentInvoice;
      const withCharge = (
        await api
          .post(`/api/v1/invoices/${current.id}/charges`)
          .send({ description: 'IOF', amountCents: 380, categoryId: find('Juros e encargos').id })
          .expect(201)
      ).body as InvoiceDetail;
      expect(withCharge.totalCents).toBe(10_380);
      const charge = withCharge.items.find((item) => item.kind === 'charge');
      const without = (
        await api.delete(`/api/v1/invoices/${current.id}/charges/${charge?.id}`).expect(200)
      ).body as InvoiceDetail;
      expect(without.totalCents).toBe(10_000);
    });
  });

  describe('ajuste do valor da fatura (Q-36)', () => {
    async function scenario() {
      const ctx = await setup();
      const created = await ctx.createCard();
      await ctx.purchase({ cardId: created.id, totalCents: 10_000 }).expect(201);
      const id = (await ctx.card(created.id)).currentInvoice.id ?? '';
      const adjust = (amountCents: number, description?: string) =>
        ctx.api.post(`/api/v1/invoices/${id}/adjustments`).send({ amountCents, description });
      return { ...ctx, created, id, adjust };
    }

    it('reduz ou aumenta centavos, entra no limite e no histórico, e pode ser removido', async () => {
      const { api, created, id, adjust, card } = await scenario();
      const less = (await adjust(-1).expect(201)).body as InvoiceDetail;
      expect(less).toMatchObject({ totalCents: 9_999, remainingCents: 9_999 });
      const item = less.items.find((row) => row.kind === 'adjustment');
      expect(item).toMatchObject({
        amountCents: -1,
        description: 'Ajuste de valor',
        category: { name: 'Outros' },
      });
      expect((await card(created.id)).usedCents).toBe(9_999);
      const more = (await adjust(3, 'Centavos do banco').expect(201)).body as InvoiceDetail;
      expect(more.totalCents).toBe(10_002);

      await api.delete(`/api/v1/invoices/${id}/charges/${item?.id}`).expect(404);
      const removed = (
        await api.delete(`/api/v1/invoices/${id}/adjustments/${item?.id}`).expect(200)
      ).body as InvoiceDetail;
      expect(removed.totalCents).toBe(10_003);
      const history = (await api.get(`/api/v1/invoices/${id}/history`).expect(200)).body as {
        action: string;
      }[];
      expect(history.map((row) => row.action)).toEqual([
        'invoice_adjustment_removed',
        'invoice_adjusted',
        'invoice_adjusted',
      ]);
    });

    it('não deixa a fatura negativa nem abaixo do que já foi pago', async () => {
      const { api, id, adjust, createAccount } = await scenario();
      const account = await createAccount();
      expect(errorCode(await adjust(-10_001).expect(422))).toBe('ADJUSTMENT_EXCEEDS');
      await adjust(0).expect(400);
      const extra = (await adjust(1).expect(201)).body as InvoiceDetail;
      await api
        .post(`/api/v1/invoices/${id}/payments`)
        .send({ accountId: account.id, amountCents: 10_001, paidOn: today() })
        .expect(201);
      expect(errorCode(await adjust(-1).expect(422))).toBe('ADJUSTMENT_EXCEEDS');
      const item = extra.items.find((row) => row.kind === 'adjustment');
      const blocked = await api.delete(`/api/v1/invoices/${id}/adjustments/${item?.id}`);
      expect(errorCode(blocked)).toBe('CHARGE_PAID');
    });

    it('fatura de outro ambiente responde 404', async () => {
      const { id } = await scenario();
      const other = await setup();
      await other.api
        .post(`/api/v1/invoices/${id}/adjustments`)
        .send({ amountCents: -1 })
        .expect(404);
    });
  });

  describe('valor de cada parcela (Q-37)', () => {
    it('redistribui os centavos sem mudar o total e mantém os valores ao editar a data', async () => {
      const { api, createCard, purchase, find } = await setup();
      const created = await createCard();
      const detail = (
        await purchase({ cardId: created.id, totalCents: 10_000, installments: 3 }).expect(201)
      ).body as PurchaseDetail;
      const put = (amounts: number[], version: number) =>
        api.put(`/api/v1/purchases/${detail.id}/installments`).send({ amounts, version });

      for (const wrong of [
        [3334, 3334, 3333],
        [3333, 3333, 3333],
        [5000, 5000],
      ]) {
        expect(errorCode(await put(wrong, detail.version).expect(422))).toBe(
          'INSTALLMENTS_SUM_MISMATCH',
        );
      }
      await put([10_000, 0, 0], detail.version).expect(400);

      const adjusted = (await put([3333, 3333, 3334], detail.version).expect(200))
        .body as PurchaseDetail;
      expect(adjusted.installments.map((item) => item.amountCents)).toEqual([3333, 3333, 3334]);
      expect(adjusted.totalCents).toBe(10_000);
      expect(adjusted.version).toBe(detail.version + 1);
      expect(errorCode(await put([3334, 3333, 3333], detail.version).expect(409))).toBe(
        'VERSION_CONFLICT',
      );

      const body = {
        cardId: created.id,
        description: 'Compra',
        totalCents: 10_000,
        date: addDays(today(), -1),
        installments: 3,
        categoryId: find('Compras').id,
      };
      const moved = (
        await api
          .put(`/api/v1/purchases/${detail.id}`)
          .send({ ...body, version: adjusted.version })
          .expect(200)
      ).body as PurchaseDetail;
      expect(moved.installments.map((item) => item.amountCents)).toEqual([3333, 3333, 3334]);
      const resized = (
        await api
          .put(`/api/v1/purchases/${detail.id}`)
          .send({ ...body, totalCents: 10_001, version: moved.version })
          .expect(200)
      ).body as PurchaseDetail;
      expect(resized.installments.map((item) => item.amountCents)).toEqual([3334, 3334, 3333]);

      const other = await setup();
      await other.api
        .put(`/api/v1/purchases/${detail.id}/installments`)
        .send({ amounts: [3334, 3333, 3334], version: resized.version })
        .expect(404);
    });

    it('parcela em fatura com pagamento não muda; as outras, sim', async () => {
      const { api, createAccount, createCard, purchase, card } = await setup();
      const account = await createAccount();
      const created = await createCard();
      const detail = (
        await purchase({ cardId: created.id, totalCents: 10_000, installments: 3 }).expect(201)
      ).body as PurchaseDetail;
      const current = (await card(created.id)).currentInvoice;
      await api
        .post(`/api/v1/invoices/${current.id}/payments`)
        .send({ accountId: account.id, amountCents: 3334, paidOn: today() })
        .expect(201);
      const put = (amounts: number[]) =>
        api
          .put(`/api/v1/purchases/${detail.id}/installments`)
          .send({ amounts, version: detail.version });
      expect(errorCode(await put([3333, 3333, 3334]).expect(422))).toBe('INSTALLMENT_LOCKED');
      const adjusted = (await put([3334, 3332, 3334]).expect(200)).body as PurchaseDetail;
      expect(adjusted.installments.map((item) => [item.amountCents, item.adjustable])).toEqual([
        [3334, false],
        [3332, true],
        [3334, true],
      ]);
    });
  });

  describe('estornos, cancelamento, edição e antecipação (RF090–RF092)', () => {
    it('estorno parcial vira crédito na fatura aberta; não passa do total', async () => {
      const { api, createCard, purchase, card } = await setup();
      const created = await createCard();
      const detail = (await purchase({ cardId: created.id, totalCents: 10_000 }).expect(201))
        .body as PurchaseDetail;
      const refunded = (
        await api
          .post(`/api/v1/purchases/${detail.id}/refunds`)
          .send({ amountCents: 3000 })
          .expect(200)
      ).body as PurchaseDetail;
      expect(refunded.creditedCents).toBe(3000);
      expect((await card(created.id)).currentInvoice.totalCents).toBe(7000);
      const over = await api
        .post(`/api/v1/purchases/${detail.id}/refunds`)
        .send({ amountCents: 7001 })
        .expect(422);
      expect(errorCode(over)).toBe('AMOUNT_EXCEEDS_REMAINING');
    });

    it('cancelamento: tira parcelas não faturadas e credita as já pagas na próxima fatura', async () => {
      const { api, createAccount, createCard, purchase, card, invoice } = await setup();
      const account = await createAccount();
      const created = await createCard();
      const detail = (
        await purchase({ cardId: created.id, totalCents: 9000, installments: 3 }).expect(201)
      ).body as PurchaseDetail;
      const current = (await card(created.id)).currentInvoice;
      await api
        .post(`/api/v1/invoices/${current.id}/payments`)
        .send({ accountId: account.id, amountCents: 3000, paidOn: today() })
        .expect(201);

      const canceled = (await api.post(`/api/v1/purchases/${detail.id}/cancel`).expect(200))
        .body as PurchaseDetail;
      expect(canceled.status).toBe('canceled');
      expect(canceled.installments.map((item) => item.number)).toEqual([1]);
      expect(canceled.credits).toHaveLength(1);
      expect(canceled.credits[0]?.amountCents).toBe(-3000);
      // O crédito vai para a primeira fatura aberta sem pagamento (a seguinte).
      const target = await invoice(canceled.credits[0]?.invoiceId ?? '');
      expect(target.closingDate > current.closingDate).toBe(true);
      expect(target.totalCents).toBe(-3000);
      expect(errorCode(await api.post(`/api/v1/purchases/${detail.id}/cancel`).expect(409))).toBe(
        'INVALID_STATE',
      );
      // Histórico preservado (RN013).
      const history = (await api.get(`/api/v1/purchases/${detail.id}/history`).expect(200))
        .body as { action: string }[];
      expect(history.map((item) => item.action)).toEqual(['purchase_canceled', 'created']);
    });

    it('Q-38: cancelar leva junto o estorno ainda não faturado', async () => {
      const { api, createCard, purchase, card } = await setup();
      const created = await createCard();
      await purchase({ cardId: created.id, totalCents: 5000 }).expect(201);
      const detail = (
        await purchase({ cardId: created.id, totalCents: 9000, installments: 3 }).expect(201)
      ).body as PurchaseDetail;
      await api
        .post(`/api/v1/purchases/${detail.id}/refunds`)
        .send({ amountCents: 2000 })
        .expect(200);
      const canceled = (await api.post(`/api/v1/purchases/${detail.id}/cancel`).expect(200))
        .body as PurchaseDetail;
      expect(canceled).toMatchObject({ credits: [], installments: [], creditedCents: 0 });
      const after = await card(created.id);
      expect(after.currentInvoice.totalCents).toBe(5000);
      expect(after.usedCents).toBe(5000);
    });

    it('Q-38: com a fatura do estorno já paga, devolve só a diferença', async () => {
      const { api, createAccount, createCard, purchase, card } = await setup();
      const account = await createAccount();
      const created = await createCard();
      const detail = (
        await purchase({ cardId: created.id, totalCents: 9000, installments: 3 }).expect(201)
      ).body as PurchaseDetail;
      const refund = (amountCents: number) =>
        api.post(`/api/v1/purchases/${detail.id}/refunds`).send({ amountCents }).expect(200);
      await refund(1000);
      const current = (await card(created.id)).currentInvoice;
      await api
        .post(`/api/v1/invoices/${current.id}/payments`)
        .send({ accountId: account.id, amountCents: 2000, paidOn: today() })
        .expect(201);
      // Este já cai na fatura seguinte, ainda aberta: sai com o cancelamento.
      await refund(500);
      const canceled = (await api.post(`/api/v1/purchases/${detail.id}/cancel`).expect(200))
        .body as PurchaseDetail;
      expect(canceled.installments.map((item) => item.amountCents)).toEqual([3000]);
      expect(canceled.credits.map((item) => item.amountCents)).toEqual([-1000, -2000]);
      // A compra soma zero: o usado do cartão é só o que foi pago a mais (nada).
      expect((await card(created.id)).usedCents).toBe(0);
    });

    it('Q-38: estorno faturado maior que as parcelas faturadas mantém só o que ele cobriu', async () => {
      const { api, createAccount, createCard, purchase, card } = await setup();
      const account = await createAccount();
      const created = await createCard();
      await purchase({ cardId: created.id, totalCents: 20_000 }).expect(201);
      const detail = (
        await purchase({ cardId: created.id, totalCents: 9000, installments: 3 }).expect(201)
      ).body as PurchaseDetail;
      await api
        .post(`/api/v1/purchases/${detail.id}/refunds`)
        .send({ amountCents: 7000 })
        .expect(200);
      const current = (await card(created.id)).currentInvoice;
      await api
        .post(`/api/v1/invoices/${current.id}/payments`)
        .send({ accountId: account.id, amountCents: 16_000, paidOn: today() })
        .expect(201);
      const canceled = (await api.post(`/api/v1/purchases/${detail.id}/cancel`).expect(200))
        .body as PurchaseDetail;
      expect(canceled.installments.map((item) => item.amountCents)).toEqual([3000, 3000, 1000]);
      expect(canceled.credits.map((item) => item.amountCents)).toEqual([-7000]);
    });

    it('Q-38: a migration tira só o crédito que sobrou de cancelamentos antigos', async () => {
      const { api, createCard, purchase, card } = await setup();
      const created = await createCard();
      const keep = (await purchase({ cardId: created.id, totalCents: 5000 }).expect(201))
        .body as PurchaseDetail;
      const old = (await purchase({ cardId: created.id, totalCents: 9000 }).expect(201))
        .body as PurchaseDetail;
      for (const [id, amountCents] of [
        [keep.id, 300],
        [old.id, 2000],
        [old.id, 1000],
      ] as const) {
        await api.post(`/api/v1/purchases/${id}/refunds`).send({ amountCents }).expect(200);
      }
      const dataSource = app.get(DataSource);
      // Como o cancelamento antigo deixava: sem parcela, com os créditos. Aqui, 500 eram devidos.
      await dataSource.query(
        "UPDATE invoice_items SET amount_cents = 500 WHERE purchase_id = $1 AND kind = 'installment'",
        [old.id],
      );
      await dataSource.query("UPDATE purchases SET status = 'canceled' WHERE id = $1", [old.id]);
      await dataSource.transaction((manager) => {
        if (!manager.queryRunner) throw new Error('Sem transação');
        return new InvoiceAdjustments1799020800000().up(manager.queryRunner);
      });
      const fixed = (await api.get(`/api/v1/purchases/${old.id}`).expect(200))
        .body as PurchaseDetail;
      expect(fixed.credits.map((item) => item.amountCents)).toEqual([-500]);
      expect((await card(created.id)).currentInvoice.totalCents).toBe(4700);
      const history = (await api.get(`/api/v1/purchases/${old.id}/history`).expect(200)).body as {
        summary: string;
      }[];
      expect(history[0]?.summary).toMatch(/^Correção: crédito de R\$\s25,00/);
    });

    it('Q-17: sem parcela faturada a edição é livre; depois, só dados descritivos', async () => {
      const { api, createAccount, createCard, purchase, card, find } = await setup();
      const account = await createAccount();
      const created = await createCard();
      const detail = (
        await purchase({ cardId: created.id, totalCents: 9000, installments: 3 }).expect(201)
      ).body as PurchaseDetail;
      const body = {
        cardId: created.id,
        description: 'Compra',
        totalCents: 12_000,
        date: today(),
        installments: 4,
        categoryId: find('Compras').id,
        version: detail.version,
      };
      const edited = (await api.put(`/api/v1/purchases/${detail.id}`).send(body).expect(200))
        .body as PurchaseDetail;
      expect(edited.installments.map((item) => item.amountCents)).toEqual([3000, 3000, 3000, 3000]);
      expect((await card(created.id)).usedCents).toBe(12_000);

      const current = (await card(created.id)).currentInvoice;
      await api
        .post(`/api/v1/invoices/${current.id}/payments`)
        .send({ accountId: account.id, amountCents: 1000, paidOn: today() })
        .expect(201);
      const locked = await api
        .put(`/api/v1/purchases/${detail.id}`)
        .send({ ...body, totalCents: 8000, version: edited.version })
        .expect(422);
      expect(errorCode(locked)).toBe('PURCHASE_LOCKED');
      const renamed = (
        await api
          .put(`/api/v1/purchases/${detail.id}`)
          .send({
            ...body,
            description: 'Notebook',
            categoryId: find('Educação').id,
            version: edited.version,
          })
          .expect(200)
      ).body as PurchaseDetail;
      expect(renamed).toMatchObject({ description: 'Notebook', locked: true, totalCents: 12_000 });
      expect(renamed.category.name).toBe('Educação');
      const stale = await api
        .put(`/api/v1/purchases/${detail.id}`)
        .send({ ...body, description: 'X', version: edited.version })
        .expect(409);
      expect(errorCode(stale)).toBe('VERSION_CONFLICT');
    });

    it('RF092: antecipa as últimas parcelas para a fatura atual, com desconto', async () => {
      const { api, createCard, purchase, card } = await setup();
      const created = await createCard();
      const detail = (
        await purchase({ cardId: created.id, totalCents: 40_000, installments: 4 }).expect(201)
      ).body as PurchaseDetail;
      const anticipated = (
        await api
          .post(`/api/v1/purchases/${detail.id}/anticipate`)
          .send({ count: 2, discountCents: 1000 })
          .expect(200)
      ).body as PurchaseDetail;
      const current = (await card(created.id)).currentInvoice;
      const moved = anticipated.installments.filter((item) => item.anticipated);
      expect(moved.map((item) => item.number)).toEqual([3, 4]);
      expect(moved.every((item) => item.invoiceId === current.id)).toBe(true);
      expect(current.totalCents).toBe(10_000 * 3 - 1000);
      expect((await card(created.id)).usedCents).toBe(39_000);
      const tooMany = await api
        .post(`/api/v1/purchases/${detail.id}/anticipate`)
        .send({ count: 2 })
        .expect(422);
      expect(errorCode(tooMany)).toBe('ANTICIPATE_EXCEEDS');
    });
  });

  describe('Q-16 / RN023: mudança de ciclo', () => {
    async function scenario() {
      const ctx = await setup();
      const created = await ctx.createCard({ closingDay: 10, dueDay: 17 });
      const detail = (
        await ctx.purchase({ cardId: created.id, totalCents: 3000, installments: 3 }).expect(201)
      ).body as PurchaseDetail;
      const body = {
        name: 'Cartão',
        brand: 'visa',
        limitCents: 100_000,
        closingDay: 25,
        dueDay: 5,
        color: 'violet',
        icon: 'credit-card',
        version: created.version,
      };
      return { ...ctx, created, detail, body };
    }
    const before = { closingDay: 10, dueDay: 17, appliesAfter: null };

    it('exige a escolha de quando a mudança vale', async () => {
      const { api, created, body } = await scenario();
      const response = await api.put(`/api/v1/cards/${created.id}`).send(body).expect(422);
      expect(errorCode(response)).toBe('CYCLE_CHANGE_REQUIRED');
    });

    it('"a partir da próxima": a fatura atual mantém as datas', async () => {
      const { api, created, detail, body } = await scenario();
      const openClosing = invoiceForDate([before], today()).closingDate;
      await api
        .put(`/api/v1/cards/${created.id}`)
        .send({ ...body, cycleChange: 'next' })
        .expect(200);
      const after = (await api.get(`/api/v1/purchases/${detail.id}`).expect(200))
        .body as PurchaseDetail;
      const expected = installmentInvoices(
        [before, { closingDay: 25, dueDay: 5, appliesAfter: openClosing }],
        today(),
        3,
      );
      expect(after.installments[0]?.closingDate).toBe(openClosing);
      expect(
        after.installments.map((item) => ({
          closingDate: item.closingDate,
          dueDate: item.dueDate,
        })),
      ).toEqual(expected);
    });

    it('"já na atual": a fatura aberta passa a seguir o novo ciclo', async () => {
      const { api, created, detail, body, card } = await scenario();
      await api
        .put(`/api/v1/cards/${created.id}`)
        .send({ ...body, cycleChange: 'current' })
        .expect(200);
      const segments = [before, { closingDay: 25, dueDay: 5, appliesAfter: today() }];
      const after = (await api.get(`/api/v1/purchases/${detail.id}`).expect(200))
        .body as PurchaseDetail;
      expect(
        after.installments.map((item) => ({
          closingDate: item.closingDate,
          dueDate: item.dueDate,
        })),
      ).toEqual(installmentInvoices(segments, today(), 3));
      const updated = await card(created.id);
      expect(updated).toMatchObject({ closingDay: 25, dueDay: 5, usedCents: 3000 });
      expect(updated.currentInvoice.closingDate).toBe(
        invoiceForDate(segments, today()).closingDate,
      );
      const history = (await api.get(`/api/v1/cards/${created.id}/history`).expect(200)).body as {
        action: string;
      }[];
      expect(history.map((item) => item.action)).toEqual(['cycle_changed', 'updated', 'created']);
    });
  });

  describe('Q-26: correção do ciclo cadastrado errado', () => {
    const wrong = { closingDay: 15, dueDay: 10 };
    const right = { closingDay: 5, dueDay: 10 };
    const cardBody = (created: Card, version: number, cycle: typeof right) => ({
      name: created.name,
      brand: 'visa',
      limitCents: 10_000_000,
      color: 'violet',
      icon: 'credit-card',
      version,
      ...cycle,
    });
    const placement = (detail: PurchaseDetail) =>
      detail.installments.map(({ number, amountCents, dueDate, closingDate }) => ({
        number,
        amountCents,
        dueDate,
        closingDate,
      }));

    it.each(['junto com a mudança', 'depois de uma mudança comum'])(
      'recalcula tudo como se o cartão nascesse certo (%s)',
      async (when) => {
        const ctx = await setup();
        const { api, createCard, purchase, card } = ctx;
        const fixed = await createCard({ name: 'Corrigido', limitCents: 10_000_000, ...wrong });
        const control = await createCard({ name: 'Certo', limitCents: 10_000_000, ...right });
        const dates = [-215, -190, -150, -118, -84, -70, -45, -20, -7, 0].map((days) =>
          addDays(today(), days),
        );
        const buy = async (cardId: string, date: string, installments: number) => {
          const schedule = (
            await api
              .get(`/api/v1/cards/${cardId}/schedule`)
              .query({ date, installments, totalCents: 10_000 })
              .expect(200)
          ).body as CardSchedule;
          return (
            await purchase({
              cardId,
              date,
              installments,
              totalCents: 10_000,
              paidOutsideCount: schedule.suggestedPaidOutside,
            }).expect(201)
          ).body as PurchaseDetail;
        };
        const pairs: [string, string][] = [];
        for (const [index, date] of dates.entries()) {
          const installments = [1, 3, 6, 10][index % 4] ?? 1;
          const a = await buy(fixed.id, date, installments);
          const b = await buy(control.id, date, installments);
          pairs.push([a.id, b.id]);
        }

        if (when === 'depois de uma mudança comum') {
          expect(fixed.hasPastCycles).toBe(false);
          const changed = (
            await api
              .put(`/api/v1/cards/${fixed.id}`)
              .send({ ...cardBody(fixed, fixed.version, right), cycleChange: 'current' })
              .expect(200)
          ).body as Card;
          expect(changed.hasPastCycles).toBe(true);
        }
        const { version } = await card(fixed.id);
        const corrected = (
          await api
            .put(`/api/v1/cards/${fixed.id}`)
            .send({ ...cardBody(fixed, version, right), cycleChange: 'correction' })
            .expect(200)
        ).body as Card;

        const read = async (id: string) =>
          (await api.get(`/api/v1/purchases/${id}`).expect(200)).body as PurchaseDetail;
        for (const [a, b] of pairs) {
          const [left, reference] = [await read(a), await read(b)];
          expect(left.paidOutsideCount).toBe(reference.paidOutsideCount);
          expect(placement(left)).toEqual(placement(reference));
        }
        const reference = await card(control.id);
        expect(corrected).toMatchObject({
          hasPastCycles: false,
          usedCents: reference.usedCents,
          overdueInvoices: reference.overdueInvoices,
        });
      },
    );

    it('fatura já paga continua quitada, com a parcela do mês certo', async () => {
      const { api, createAccount, createCard, purchase, card } = await setup();
      const account = await createAccount();
      const created = await createCard({ limitCents: 10_000_000, ...wrong });
      const segments = (cycle: typeof right) => [{ ...cycle, appliesAfter: null }];
      // Compra que o ciclo errado joga um mês à frente e cuja 1ª parcela já venceu.
      const date = Array.from({ length: 60 }, (_, index) => addDays(today(), -65 - index)).find(
        (candidate) => {
          const old = installmentInvoices(segments(wrong), candidate, 1)[0];
          const real = installmentInvoices(segments(right), candidate, 1)[0];
          return old && real && old.dueDate < today() && old.dueDate > real.dueDate;
        },
      );
      const detail = (
        await purchase({ cardId: created.id, date, installments: 6, totalCents: 6000 }).expect(201)
      ).body as PurchaseDetail;
      const first = detail.installments[0];
      await api
        .post(`/api/v1/invoices/${first?.invoiceId ?? ''}/payments`)
        .send({ accountId: account.id, amountCents: 1000, paidOn: today() })
        .expect((response) => expect(response.status).toBeLessThan(300));

      await api
        .put(`/api/v1/cards/${created.id}`)
        .send({ ...cardBody(created, created.version, right), cycleChange: 'correction' })
        .expect(200);

      const after = (await api.get(`/api/v1/purchases/${detail.id}`).expect(200))
        .body as PurchaseDetail;
      expect(after.paidOutsideCount).toBe(1);
      expect(after.installments[0]?.status).toBe('paid_outside');
      expect(after.installments[1]).toMatchObject({
        invoiceId: first?.invoiceId,
        dueDate: first?.dueDate,
        status: 'paid',
      });
      expect((await card(created.id)).usedCents).toBe(4000);
      const history = (await api.get(`/api/v1/cards/${created.id}/history`).expect(200)).body as {
        summary: string;
      }[];
      expect(history[0]?.summary).toContain('Ciclo corrigido');
    });
  });

  it('categoria usada em compra exige reclassificação e leva a compra junto', async () => {
    const { api, createCard, purchase, find } = await setup();
    const created = await createCard();
    const detail = (
      await purchase({
        cardId: created.id,
        totalCents: 1000,
        categoryId: find('Lazer').id,
      }).expect(201)
    ).body as PurchaseDetail;
    const lazer = find('Lazer');
    expect(
      errorCode(await api.post(`/api/v1/categories/${lazer.id}/delete`).send({}).expect(409)),
    ).toBe('CATEGORY_IN_USE');
    await api
      .post(`/api/v1/categories/${lazer.id}/delete`)
      .send({ reassignToId: find('Compras').id })
      .expect(204);
    const moved = (await api.get(`/api/v1/purchases/${detail.id}`).expect(200))
      .body as PurchaseDetail;
    expect(moved.category.name).toBe('Compras');
  });

  it('CT003 / RNF002: cartão, fatura e compra de outro usuário → 404', async () => {
    const owner = await setup();
    const created = await owner.createCard();
    const detail = (await owner.purchase({ cardId: created.id, totalCents: 1000 }).expect(201))
      .body as PurchaseDetail;
    const invoiceId = detail.installments[0]?.invoiceId ?? '';
    const ownerAccount = await owner.createAccount();

    const intruder = await setup();
    const myAccount = await intruder.createAccount();
    const { api } = intruder;
    const attempts = [
      api.get(`/api/v1/cards/${created.id}`),
      api.put(`/api/v1/cards/${created.id}`).send({
        name: 'x',
        brand: 'visa',
        limitCents: 1,
        closingDay: 10,
        dueDay: 17,
        color: 'blue',
        icon: 'credit-card',
        version: 1,
      }),
      api.post(`/api/v1/cards/${created.id}/archive`),
      api.delete(`/api/v1/cards/${created.id}`),
      api.get(`/api/v1/cards/${created.id}/invoices`),
      api.get(`/api/v1/cards/${created.id}/schedule`).query({ date: today() }),
      api.get(`/api/v1/cards/${created.id}/history`),
      intruder.purchase({ cardId: created.id, totalCents: 1000 }),
      api.get(`/api/v1/purchases/${detail.id}`),
      api.post(`/api/v1/purchases/${detail.id}/cancel`),
      api.post(`/api/v1/purchases/${detail.id}/refunds`).send({ amountCents: 1 }),
      api.post(`/api/v1/purchases/${detail.id}/anticipate`).send({ count: 1 }),
      api.get(`/api/v1/purchases/${detail.id}/history`),
      api.get(`/api/v1/invoices/${invoiceId}`),
      api
        .post(`/api/v1/invoices/${invoiceId}/payments`)
        .send({ accountId: myAccount.id, amountCents: 1, paidOn: today() }),
      api.get(`/api/v1/invoices/${invoiceId}/history`),
      api
        .post(`/api/v1/invoices/${invoiceId}/charges`)
        .send({ description: 'x', amountCents: 1, categoryId: intruder.find('Compras').id }),
      // Pagar a própria fatura com a conta de outro usuário também é 404.
      owner.api
        .post(`/api/v1/invoices/${invoiceId}/payments`)
        .send({ accountId: myAccount.id, amountCents: 1, paidOn: today() }),
      api.get('/api/v1/cards/nao-e-uuid'),
    ];
    for (const attempt of attempts) expect((await attempt).status).toBe(404);
    const list = (await api.get('/api/v1/purchases').expect(200)).body as { total: number };
    expect(list.total).toBe(0);
    expect(ownerAccount.id).toBeTruthy();
  });
});
