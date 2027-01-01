import {
  Body,
  Controller,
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
  type PurchaseAnticipateData,
  type PurchaseCreateData,
  type PurchaseDetail,
  type PurchaseInstallmentsData,
  type PurchaseList,
  type PurchaseListQuery,
  type PurchaseRefundData,
  type PurchaseUpdateData,
  purchaseAnticipateSchema,
  purchaseCreateSchema,
  purchaseInstallmentsSchema,
  purchaseListQuerySchema,
  purchaseRefundSchema,
  purchaseUpdateSchema,
} from '@opelaris/shared';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { CurrentAuth } from '../../common/auth/decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { PurchasesService } from './purchases.service.js';
import { uuidParam } from './uuid-param.js';

@ApiTags('Compras no cartão')
@ApiBearerAuth()
@Controller('purchases')
export class PurchasesController {
  constructor(private readonly purchases: PurchasesService) {}

  @Get()
  list(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(purchaseListQuerySchema)) query: PurchaseListQuery,
  ): Promise<PurchaseList> {
    return this.purchases.list(auth.workspaceId, query);
  }

  @Post()
  @ApiOperation({
    summary: 'Compra à vista ou parcelada (UC004); acima do limite exige confirmação.',
  })
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(purchaseCreateSchema)) body: PurchaseCreateData,
  ): Promise<PurchaseDetail> {
    return this.purchases.create(auth, body);
  }

  @Get(':id')
  get(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<PurchaseDetail> {
    return this.purchases.get(auth.workspaceId, id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Edita compra respeitando parcelas faturadas (Q-17).' })
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Body(new ZodValidationPipe(purchaseUpdateSchema)) body: PurchaseUpdateData,
  ): Promise<PurchaseDetail> {
    return this.purchases.update(auth, id, body);
  }

  @Put(':id/installments')
  @ApiOperation({ summary: 'Redistribui o valor das parcelas sem mudar o total (Q-37).' })
  adjustInstallments(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Body(new ZodValidationPipe(purchaseInstallmentsSchema)) body: PurchaseInstallmentsData,
  ): Promise<PurchaseDetail> {
    return this.purchases.adjustInstallments(auth, id, body);
  }

  @Post(':id/refunds')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Estorno parcial: crédito na próxima fatura aberta.' })
  refund(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Body(new ZodValidationPipe(purchaseRefundSchema)) body: PurchaseRefundData,
  ): Promise<PurchaseDetail> {
    return this.purchases.refund(auth, id, body);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancela: tira parcelas não faturadas e credita as faturadas.' })
  cancel(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<PurchaseDetail> {
    return this.purchases.cancel(auth, id);
  }

  @Post(':id/anticipate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Antecipa as últimas parcelas para a fatura atual (RF092).' })
  anticipate(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Body(new ZodValidationPipe(purchaseAnticipateSchema)) body: PurchaseAnticipateData,
  ): Promise<PurchaseDetail> {
    return this.purchases.anticipate(auth, id, body);
  }

  @Get(':id/history')
  history(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<HistoryEvent[]> {
    return this.purchases.history(auth, id);
  }
}
