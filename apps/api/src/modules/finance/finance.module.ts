import { Module } from '@nestjs/common';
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
import { FINANCE_ENTITIES } from './entities.js';
import { HistoryService } from './history.service.js';
import { InvoiceBook } from './invoice-book.service.js';
import { InvoicesController } from './invoices.controller.js';
import { InvoicesService } from './invoices.service.js';
import { LedgerService } from './ledger.service.js';
import { PurchasesController } from './purchases.controller.js';
import { PurchasesService } from './purchases.service.js';
import { TransactionsController } from './transactions.controller.js';
import { TransactionsService } from './transactions.service.js';
import { TransfersController } from './transfers.controller.js';
import { TransfersService } from './transfers.service.js';

/**
 * Núcleo financeiro: contas, categorias, receitas/despesas, transferências (Etapa 5),
 * crédito (Etapa 6) e planejamento — gastos por categoria, limites e metas (Etapa 7).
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
    PurchasesService,
    InvoicesService,
    BudgetsService,
    AnalyticsService,
  ],
})
export class FinanceModule {}
