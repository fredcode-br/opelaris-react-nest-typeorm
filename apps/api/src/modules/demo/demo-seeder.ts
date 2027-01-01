import { Injectable } from '@nestjs/common';
import {
  accountCreateSchema,
  addDays,
  budgetCreateSchema,
  cardCreateSchema,
  dateWithClampedDay,
  DEFAULT_TIMEZONE,
  invoicePaymentCreateSchema,
  personCreateSchema,
  piggyBankCreateSchema,
  purchaseCreateSchema,
  shiftYearMonth,
  todayInTimezone,
  transactionCreateSchema,
  transferCreateSchema,
  type YearMonth,
  yearMonthKey,
} from '@opelaris/shared';
import { DataSource } from 'typeorm';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { AccountsService } from '../finance/accounts.service.js';
import { BudgetsService } from '../finance/budgets.service.js';
import { CardsService } from '../finance/cards.service.js';
import { InvoiceBook } from '../finance/invoice-book.service.js';
import { InvoicesService } from '../finance/invoices.service.js';
import { PeopleService } from '../finance/people.service.js';
import { PiggyBanksService } from '../finance/piggy-banks.service.js';
import { PurchasesService } from '../finance/purchases.service.js';
import { TransactionsService } from '../finance/transactions.service.js';
import { TransfersService } from '../finance/transfers.service.js';

/** Variação determinística (sem aleatoriedade: a demonstração é sempre igual para o mesmo dia). */
const vary = (base: number, seed: number, spread: number) =>
  base + (((seed * 7919) % (2 * spread + 1)) - spread);

/**
 * Popula a demonstração (RF131) com 3 meses de histórico, o mês atual e contas do próximo,
 * sempre pelas mesmas regras do sistema: usa os services, nunca SQL direto.
 * Todos os dados são fictícios.
 */
@Injectable()
export class DemoSeeder {
  constructor(
    private readonly dataSource: DataSource,
    private readonly accounts: AccountsService,
    private readonly transactions: TransactionsService,
    private readonly transfers: TransfersService,
    private readonly cards: CardsService,
    private readonly purchases: PurchasesService,
    private readonly invoices: InvoicesService,
    private readonly book: InvoiceBook,
    private readonly budgets: BudgetsService,
    private readonly piggyBanks: PiggyBanksService,
    private readonly people: PeopleService,
  ) {}

  async seed(ctx: AuthContext): Promise<void> {
    const now = todayInTimezone(DEFAULT_TIMEZONE);
    const [year, month] = now.split('-').map(Number) as [number, number];
    const current: YearMonth = { year, month };
    const first = shiftYearMonth(current, -3);
    const start = dateWithClampedDay(first.year, first.month, 1);
    const category = await this.categoryIds(ctx.workspaceId);

    const account = async (
      name: string,
      type: string,
      cents: number,
      color: string,
      icon: string,
    ) =>
      (
        await this.accounts.create(
          ctx,
          accountCreateSchema.parse({
            name,
            type,
            initialBalanceCents: cents,
            initialBalanceDate: start,
            color,
            icon,
          }),
        )
      ).id;
    const checking = await account('Conta Corrente', 'checking', 420_000, 'blue', 'landmark');
    const savings = await account('Poupança', 'savings', 1_200_000, 'emerald', 'piggy-bank');
    const wallet = await account('Carteira', 'wallet', 18_000, 'amber', 'wallet');

    const card = (
      await this.cards.create(
        ctx,
        cardCreateSchema.parse({
          name: 'Cartão Roxo',
          institution: 'Banco Fictício',
          brand: 'visa',
          limitCents: 600_000,
          closingDay: 5,
          dueDay: 12,
          defaultAccountId: checking,
          color: 'violet',
          icon: 'credit-card',
        }),
      )
    ).id;

    const entry = async (
      type: 'income' | 'expense',
      description: string,
      amountCents: number,
      categoryName: string,
      accountId: string,
      date: string,
    ) => {
      await this.transactions.create(
        ctx,
        transactionCreateSchema.parse({
          type,
          description,
          amountCents,
          categoryId: category(categoryName),
          accountId,
          date,
          dueDate: date,
          settledOn: date <= now ? date : null,
        }),
      );
    };

    // Do mês −3 ao próximo mês: contas fixas; gastos variáveis só até hoje.
    for (let offset = -3; offset <= 1; offset += 1) {
      const ym = shiftYearMonth(current, offset);
      const day = (value: number) => dateWithClampedDay(ym.year, ym.month, value);
      const seed = ym.month + ym.year;
      await entry('income', 'Salário', 680_000, 'Salário', checking, day(5));
      await entry('expense', 'Aluguel', 190_000, 'Casa e Moradia › Aluguel', checking, day(10));
      await entry(
        'expense',
        'Condomínio',
        48_000,
        'Casa e Moradia › Condomínio',
        checking,
        day(10),
      );
      await entry('expense', 'Plano de saúde', 39_000, 'Saúde › Plano de Saúde', checking, day(8));
      await entry(
        'expense',
        'Conta de luz',
        vary(21_000, seed, 4_000),
        'Casa e Moradia › Energia',
        checking,
        day(15),
      );
      await entry('expense', 'Internet', 12_000, 'Casa e Moradia › Internet', checking, day(20));
      if (offset <= 0) {
        await this.transfers.create(
          ctx,
          transferCreateSchema.parse({
            fromAccountId: checking,
            toAccountId: savings,
            amountCents: 60_000,
            date: day(6),
            description: 'Reserva do mês',
          }),
        );
      }
      const variable: [string, number, string, string, number][] = [
        ['Supermercado', vary(42_000, seed, 6_000), 'Alimentação › Supermercado', checking, 3],
        ['Padaria', vary(4_500, seed, 1_500), 'Alimentação › Padaria', wallet, 12],
        [
          'Combustível',
          vary(23_000, seed, 3_000),
          'Veículos e Transporte › Combustível',
          checking,
          14,
        ],
        ['Supermercado', vary(38_000, seed + 1, 6_000), 'Alimentação › Supermercado', checking, 17],
        ['Farmácia', vary(8_500, seed, 2_500), 'Saúde › Medicamentos', checking, 22],
      ];
      for (const [description, cents, name, accountId, value] of variable) {
        if (day(value) <= now)
          await entry('expense', description, cents, name, accountId, day(value));
      }
      if (day(28) <= now) {
        await entry(
          'income',
          'Rendimento da poupança',
          vary(6_000, seed, 800),
          'Rendimentos › Rendimentos de Conta',
          savings,
          day(28),
        );
      }
      if (day(2) <= now) {
        await this.purchase(
          ctx,
          card,
          'Streaming',
          5_590,
          1,
          category('Planos e Assinaturas › Streaming'),
          day(2),
        );
      }
    }

    // Uma conta atrasada (Q-22 aparece na previsão e nos vencimentos).
    await this.transactions.create(
      ctx,
      transactionCreateSchema.parse({
        type: 'expense',
        description: 'Conta de água',
        amountCents: 9_800,
        categoryId: category('Casa e Moradia › Água'),
        accountId: checking,
        date: addDays(now, -8),
        dueDate: addDays(now, -2),
        settledOn: null,
      }),
    );

    // Compras no cartão: parceladas no passado e uma recente.
    const back = (months: number, value: number) => {
      const ym = shiftYearMonth(current, -months);
      return dateWithClampedDay(ym.year, ym.month, value);
    };
    // Q-31, Q-32: uma compra feita por outra pessoa, que vira receita a receber dela. Demonstrações nunca enviam mensagens.
    const { id: friend } = await this.people.create(
      ctx,
      personCreateSchema.parse({ name: 'Ana (exemplo)', phone: '11900000000' }),
    );
    await this.purchase(
      ctx,
      card,
      'Geladeira',
      360_000,
      10,
      category('Casa e Moradia › Eletrodomésticos'),
      back(2, 18),
    );
    await this.purchase(
      ctx,
      card,
      'Tênis de corrida',
      45_000,
      3,
      category('Lazer'),
      back(1, 9),
      friend,
    );
    await this.purchase(
      ctx,
      card,
      'Jantar de aniversário',
      18_000,
      1,
      category('Alimentação › Restaurante'),
      back(1, 21),
    );
    await this.purchase(
      ctx,
      card,
      'Pedido no aplicativo',
      9_500,
      1,
      category('Alimentação › Delivery'),
      addDays(now, -1),
    );

    // Faturas já vencidas pagas pela conta corrente, no vencimento.
    const summaries =
      (await this.book.summaries(this.dataSource.manager, ctx.workspaceId, [card])).get(card) ?? [];
    for (const summary of summaries) {
      if (!summary.id || summary.dueDate >= now || summary.remainingCents <= 0) continue;
      await this.invoices.pay(
        ctx,
        summary.id,
        invoicePaymentCreateSchema.parse({
          accountId: checking,
          amountCents: summary.remainingCents,
          paidOn: summary.dueDate,
        }),
      );
    }

    // O que a outra pessoa devia de faturas já fechadas, ela já pagou (Q-32).
    for (const item of (await this.people.get(ctx.workspaceId, friend)).openItems) {
      if (item.dueDate >= now) continue;
      await this.transactions.settle(ctx, item.transactionId, {
        amountCents: item.amountCents,
        settledOn: item.dueDate,
      });
    }

    // Planejamento do mês (LR011).
    const monthKey = yearMonthKey(current);
    const budget = (name: string, amountCents: number) =>
      this.budgets.create(
        ctx,
        budgetCreateSchema.parse({ categoryId: category(name), month: monthKey, amountCents }),
      );
    await budget('Alimentação', 120_000);
    await budget('Casa e Moradia', 300_000);
    await budget('Veículos e Transporte', 35_000);
    await budget('Lazer', 30_000);
    await budget('Salário', 680_000);

    // Cofrinhos na poupança (Q-30): um com objetivo e outro sem.
    const piggyBank = async (
      name: string,
      icon: string,
      color: string,
      savedCents: number,
      targetCents: number | null,
    ) => {
      const { id } = await this.piggyBanks.create(
        ctx,
        piggyBankCreateSchema.parse({ accountId: savings, name, icon, color, targetCents }),
      );
      await this.piggyBanks.deposit(ctx, id, { amountCents: savedCents });
    };
    await piggyBank('Viagem de férias', 'plane', 'sky', 320_000, 500_000);
    await piggyBank('Emergências', 'piggy-bank', 'emerald', 600_000, null);
  }

  private async purchase(
    ctx: AuthContext,
    cardId: string,
    description: string,
    totalCents: number,
    installments: number,
    categoryId: string,
    date: string,
    personId: string | null = null,
  ) {
    await this.purchases.create(
      ctx,
      purchaseCreateSchema.parse({
        cardId,
        description,
        totalCents,
        installments,
        categoryId,
        date,
        personId,
        confirmOverLimit: true,
      }),
    );
  }

  /** Por caminho ("Saúde › Medicamentos"): o mesmo nome existe em mais de uma principal. */
  private async categoryIds(workspaceId: string): Promise<(name: string) => string> {
    const rows: { id: string; name: string }[] = await this.dataSource.query(
      `SELECT c.id, concat_ws(' › ', p.name, c.name) AS name
         FROM categories c LEFT JOIN categories p ON p.id = c.parent_id
        WHERE c.workspace_id = $1`,
      [workspaceId],
    );
    const byName = new Map(rows.map((row) => [row.name, row.id]));
    return (name: string) => {
      const id = byName.get(name);
      if (!id) throw new Error(`Categoria padrão ausente: ${name}`);
      return id;
    };
  }
}
