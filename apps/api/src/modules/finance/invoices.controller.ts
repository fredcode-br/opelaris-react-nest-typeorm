import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type HistoryEvent,
  type InvoiceChargeCreateData,
  type InvoiceDetail,
  type InvoicePaymentCreateData,
  invoiceChargeCreateSchema,
  invoicePaymentCreateSchema,
} from '@opelaris/shared';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { CurrentAuth } from '../../common/auth/decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { InvoicesService } from './invoices.service.js';
import { uuidParam } from './uuid-param.js';

@ApiTags('Faturas')
@ApiBearerAuth()
@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Get(':id')
  get(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<InvoiceDetail> {
    return this.invoices.get(auth.workspaceId, id);
  }

  @Post(':id/payments')
  @ApiOperation({ summary: 'Pagamento integral, parcial ou antecipado (UC005, Q-8).' })
  pay(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Body(new ZodValidationPipe(invoicePaymentCreateSchema)) body: InvoicePaymentCreateData,
  ): Promise<InvoiceDetail> {
    return this.invoices.pay(auth, id, body);
  }

  @Post(':id/payments/:paymentId/reverse')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Estorna um pagamento de fatura (RF081).' })
  reversePayment(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Param('paymentId', uuidParam()) paymentId: string,
  ): Promise<InvoiceDetail> {
    return this.invoices.reversePayment(auth, id, paymentId);
  }

  @Post(':id/charges')
  @ApiOperation({ summary: 'Lança encargo manual (RF080).' })
  addCharge(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Body(new ZodValidationPipe(invoiceChargeCreateSchema)) body: InvoiceChargeCreateData,
  ): Promise<InvoiceDetail> {
    return this.invoices.addCharge(auth, id, body);
  }

  @Delete(':id/charges/:itemId')
  removeCharge(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Param('itemId', uuidParam()) itemId: string,
  ): Promise<InvoiceDetail> {
    return this.invoices.removeCharge(auth, id, itemId);
  }

  @Get(':id/history')
  history(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<HistoryEvent[]> {
    return this.invoices.history(auth, id);
  }
}
