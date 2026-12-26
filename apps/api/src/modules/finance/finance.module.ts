import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountsController } from './accounts.controller.js';
import { AccountsService } from './accounts.service.js';
import { AnalyticsController } from './analytics.controller.js';
import { AnalyticsService } from './analytics.service.js';
import { BudgetsController } from './budgets.controller.js';
import { BudgetsService } from './budgets.service.js';
import { CardsController } from './cards.controller.js';
import { CardsService } from './cards.service.js';
import { CategoriesController } from './categories.controller.js';
import { CategoriesService } from './categories.service.js';
import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from './dashboard.service.js';
import { FINANCE_ENTITIES } from './entities.js';
import { HistoryService } from './history.service.js';
import { InvoiceBook } from './invoice-book.service.js';
import { InvoicesController } from './invoices.controller.js';
import { InvoicesService } from './invoices.service.js';
import { LedgerService } from './ledger.service.js';
import { PeopleController } from './people.controller.js';
import { PeopleService } from './people.service.js';
import { PiggyBanksController } from './piggy-banks.controller.js';
import { PiggyBanksService } from './piggy-banks.service.js';
import { PurchasesController } from './purchases.controller.js';
import { PurchasesService } from './purchases.service.js';
import { RecurrenceSyncInterceptor } from './recurrence-sync.interceptor.js';
import { ReceivablesService } from './receivables.service.js';
import { RecurrencesController } from './recurrences.controller.js';
import { RecurrencesService } from './recurrences.service.js';
import { RemindersService } from './reminders.service.js';
import { TransactionsController } from './transactions.controller.js';
import { TransactionsService } from './transactions.service.js';
import { TransfersController } from './transfers.controller.js';
import { TransfersService } from './transfers.service.js';

/**
 * Núcleo financeiro: contas, categorias, receitas/despesas, transferências (Etapa 5),
 * crédito (Etapa 6), planejamento — gastos por categoria, limites e metas (Etapa 7) — e
 * dashboard com previsão e vencimentos (Etapa 8). Compras recorrentes no cartão (LR010, Q-27).
 * Cofrinhos dentro das contas (Q-30). Pessoas e lembretes pelo WhatsApp (Q-31).
 * Receitas a receber de compras feitas para outra pessoa (Q-32).
 */
@Module({
  imports: [TypeOrmModule.forFeature(FINANCE_ENTITIES)],
  controllers: [
    AccountsController,
    CategoriesController,
    TransactionsController,
    TransfersController,
    CardsController,
    PurchasesController,
    InvoicesController,
    BudgetsController,
    AnalyticsController,
    DashboardController,
    RecurrencesController,
    PiggyBanksController,
    PeopleController,
  ],
  providers: [
    LedgerService,
    HistoryService,
    AccountsService,
    CategoriesService,
    TransactionsService,
    TransfersService,
    InvoiceBook,
    CardsService,
    ReceivablesService,
    PurchasesService,
    InvoicesService,
    BudgetsService,
    AnalyticsService,
    DashboardService,
    RecurrencesService,
    PiggyBanksService,
    PeopleService,
    RemindersService,
    { provide: APP_INTERCEPTOR, useClass: RecurrenceSyncInterceptor },
  ],
  exports: [
    AccountsService,
    TransactionsService,
    TransfersService,
    CardsService,
    PurchasesService,
    InvoicesService,
    BudgetsService,
    InvoiceBook,
    PiggyBanksService,
    PeopleService,
  ],
})
export class FinanceModule {}
