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
  type Transfer,
  type TransferCreateData,
  type TransferList,
  type TransferListQuery,
  type TransferUpdateData,
  transferConfirmSchema,
  transferCreateSchema,
  transferListQuerySchema,
  transferUpdateSchema,
} from '@opelaris/shared';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { CurrentAuth } from '../../common/auth/decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { TransfersService } from './transfers.service.js';
import { uuidParam } from './uuid-param.js';

@ApiTags('Transferências')
@ApiBearerAuth()
@Controller('transfers')
export class TransfersController {
  constructor(private readonly transfers: TransfersService) {}

  @Get()
  list(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(transferListQuerySchema)) query: TransferListQuery,
  ): Promise<TransferList> {
    return this.transfers.list(auth.workspaceId, query);
  }

  @Post()
  @ApiOperation({ summary: 'Cria transferência (efetivada até hoje; agendada se futura).' })
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(transferCreateSchema)) body: TransferCreateData,
  ): Promise<Transfer> {
    return this.transfers.create(auth, body);
  }

  @Get(':id')
  get(@CurrentAuth() auth: AuthContext, @Param('id', uuidParam()) id: string): Promise<Transfer> {
    return this.transfers.get(auth.workspaceId, id);
  }

  @Put(':id')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Body(new ZodValidationPipe(transferUpdateSchema)) body: TransferUpdateData,
  ): Promise<Transfer> {
    return this.transfers.update(auth, id, body);
  }

  @Post(':id/confirm')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Efetiva uma transferência agendada.' })
  confirm(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Body(new ZodValidationPipe(transferConfirmSchema)) body: { date: string },
  ): Promise<Transfer> {
    return this.transfers.confirm(auth, id, body.date);
  }

  @Post(':id/reverse')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Estorna uma transferência efetivada (e sua tarifa).' })
  reverse(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<Transfer> {
    return this.transfers.reverse(auth, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Exclui transferência agendada.' })
  remove(@CurrentAuth() auth: AuthContext, @Param('id', uuidParam()) id: string): Promise<void> {
    return this.transfers.remove(auth, id);
  }

  @Get(':id/history')
  history(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<HistoryEvent[]> {
    return this.transfers.history(auth, id);
  }
}
