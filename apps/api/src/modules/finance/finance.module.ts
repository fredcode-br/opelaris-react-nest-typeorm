import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountsController } from './accounts.controller.js';
import { AccountsService } from './accounts.service.js';
import { CategoriesController } from './categories.controller.js';
import { CategoriesService } from './categories.service.js';
import { FINANCE_ENTITIES } from './entities.js';
import { HistoryService } from './history.service.js';
import { LedgerService } from './ledger.service.js';
import { TransactionsController } from './transactions.controller.js';
import { TransactionsService } from './transactions.service.js';
import { TransfersController } from './transfers.controller.js';
import { TransfersService } from './transfers.service.js';

/** Núcleo financeiro: contas, categorias, receitas/despesas e transferências (Etapa 5). */
@Module({
  imports: [TypeOrmModule.forFeature(FINANCE_ENTITIES)],
  controllers: [
    AccountsController,
    CategoriesController,
    TransactionsController,
    TransfersController,
  ],
  providers: [
    LedgerService,
    HistoryService,
    AccountsService,
    CategoriesService,
    TransactionsService,
    TransfersService,
  ],
})
export class FinanceModule {}
