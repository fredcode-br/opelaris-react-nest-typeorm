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
  type Card,
  type CardCreateData,
  type CardList,
  type CardSchedule,
  type CardScheduleQuery,
  type CardUpdateData,
  type HistoryEvent,
  type InvoiceSummary,
  cardCreateSchema,
  cardScheduleQuerySchema,
  cardUpdateSchema,
} from '@opelaris/shared';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { CurrentAuth } from '../../common/auth/decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { CardsService } from './cards.service.js';
import { InvoicesService } from './invoices.service.js';
import { uuidParam } from './uuid-param.js';

@ApiTags('Cartões')
@ApiBearerAuth()
@Controller('cards')
export class CardsController {
  constructor(
    private readonly cards: CardsService,
    private readonly invoices: InvoicesService,
  ) {}

  @Get()
  list(@CurrentAuth() auth: AuthContext): Promise<CardList> {
    return this.cards.list(auth.workspaceId);
  }

  @Post()
  @ApiOperation({ summary: 'Cadastra cartão (sem número, CVV ou senha — RF071).' })
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(cardCreateSchema)) body: CardCreateData,
  ): Promise<Card> {
    return this.cards.create(auth, body);
  }

  @Get(':id')
  get(@CurrentAuth() auth: AuthContext, @Param('id', uuidParam()) id: string): Promise<Card> {
    return this.cards.get(auth.workspaceId, id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Edita cartão; mudança de ciclo exige `cycleChange` (Q-16).' })
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Body(new ZodValidationPipe(cardUpdateSchema)) body: CardUpdateData,
  ): Promise<Card> {
    return this.cards.update(auth, id, body);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  archive(@CurrentAuth() auth: AuthContext, @Param('id', uuidParam()) id: string): Promise<Card> {
    return this.cards.setArchived(auth, id, true);
  }

  @Post(':id/unarchive')
  @HttpCode(HttpStatus.OK)
  unarchive(@CurrentAuth() auth: AuthContext, @Param('id', uuidParam()) id: string): Promise<Card> {
    return this.cards.setArchived(auth, id, false);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Exclui cartão sem compras nem faturas (RF070).' })
  remove(@CurrentAuth() auth: AuthContext, @Param('id', uuidParam()) id: string): Promise<void> {
    return this.cards.remove(auth, id);
  }

  @Get(':id/invoices')
  @ApiOperation({ summary: 'Faturas anteriores, atual e futuras (RF076).' })
  invoicesOf(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<InvoiceSummary[]> {
    return this.invoices.listForCard(auth.workspaceId, id);
  }

  @Get(':id/schedule')
  @ApiOperation({ summary: 'Prévia das faturas de cada parcela e do limite.' })
  schedule(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Query(new ZodValidationPipe(cardScheduleQuerySchema)) query: CardScheduleQuery,
  ): Promise<CardSchedule> {
    return this.cards.schedule(auth.workspaceId, id, query);
  }

  @Get(':id/history')
  history(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<HistoryEvent[]> {
    return this.cards.history(auth, id);
  }
}
