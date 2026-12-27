import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type HistoryEvent,
  type SettlementCreateInput,
  settlementCreateSchema,
  type TransactionCreateData,
  type TransactionDeleteQuery,
  type TransactionDetail,
  type TransactionList,
  type TransactionListQuery,
  type TransactionUpdateData,
  transactionCreateSchema,
  transactionDeleteQuerySchema,
  transactionListQuerySchema,
  transactionUpdateSchema,
} from '@opelaris/shared';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { CurrentAuth } from '../../common/auth/decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { TransactionsService } from './transactions.service.js';
import { uuidParam } from './uuid-param.js';

@ApiTags('Receitas e despesas')
@ApiBearerAuth()
@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactions: TransactionsService) {}

  @Get()
  @ApiOperation({ summary: 'Lista com filtros, pesquisa, ordenação e paginação.' })
  list(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(transactionListQuerySchema)) query: TransactionListQuery,
  ): Promise<TransactionList> {
    return this.transactions.list(auth.workspaceId, query);
  }

  @Post()
  @ApiOperation({ summary: 'Cria um lançamento ou, com `installment`, as parcelas (Q-35).' })
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(transactionCreateSchema)) body: TransactionCreateData,
  ): Promise<TransactionDetail> {
    return this.transactions.create(auth, body);
  }

  @Get(':id')
  get(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<TransactionDetail> {
    return this.transactions.get(auth.workspaceId, id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Edita e recalcula saldos pelo ledger (Q-15).' })
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Body(new ZodValidationPipe(transactionUpdateSchema)) body: TransactionUpdateData,
  ): Promise<TransactionDetail> {
    return this.transactions.update(auth, id, body);
  }

  @Post(':id/settlements')
  @ApiOperation({ summary: 'Registra pagamento/recebimento total ou parcial.' })
  settle(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Body(new ZodValidationPipe(settlementCreateSchema)) body: SettlementCreateInput,
  ): Promise<TransactionDetail> {
    return this.transactions.settle(auth, id, body);
  }

  @Post(':id/settlements/:settlementId/reverse')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Estorna um pagamento (o lançamento volta a pendente).' })
  reverseSettlement(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Param('settlementId', uuidParam()) settlementId: string,
  ): Promise<TransactionDetail> {
    return this.transactions.reverseSettlement(auth, id, settlementId);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancela e estorna todos os pagamentos.' })
  cancel(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<TransactionDetail> {
    return this.transactions.cancel(auth, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Exclui lançamento pendente sem pagamentos.' })
  remove(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Query(new ZodValidationPipe(transactionDeleteQuerySchema)) query: TransactionDeleteQuery,
  ): Promise<void> {
    return this.transactions.remove(auth, id, query.scope);
  }

  @Get(':id/history')
  history(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<HistoryEvent[]> {
    return this.transactions.history(auth, id);
  }
}
