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
  type Budget,
  type BudgetCopyData,
  type BudgetCreateData,
  type BudgetMonth,
  type BudgetRepeatData,
  type BudgetRepeatResult,
  type BudgetUpdateData,
  type HistoryEvent,
  budgetCopySchema,
  budgetCreateSchema,
  budgetMonthQuerySchema,
  budgetRepeatSchema,
  budgetUpdateSchema,
} from '@opelaris/shared';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { CurrentAuth } from '../../common/auth/decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { BudgetsService } from './budgets.service.js';
import { uuidParam } from './uuid-param.js';

@ApiTags('Planejamento')
@ApiBearerAuth()
@Controller('budgets')
export class BudgetsController {
  constructor(private readonly budgets: BudgetsService) {}

  @Get()
  @ApiOperation({ summary: 'Limites de despesa e metas de receita do mês, com indicadores.' })
  month(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(budgetMonthQuerySchema)) query: { month: string },
  ): Promise<BudgetMonth> {
    return this.budgets.month(auth.workspaceId, query.month);
  }

  @Post()
  @ApiOperation({ summary: 'Cria limite (categoria de despesa) ou meta (categoria de receita).' })
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(budgetCreateSchema)) body: BudgetCreateData,
  ): Promise<Budget> {
    return this.budgets.create(auth, body);
  }

  @Post('copy')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Copia os limites e metas do mês anterior sem sobrescrever (Q-21).' })
  copy(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(budgetCopySchema)) body: BudgetCopyData,
  ): Promise<BudgetRepeatResult> {
    return this.budgets.copyFromPrevious(auth, body);
  }

  @Get(':id')
  get(@CurrentAuth() auth: AuthContext, @Param('id', uuidParam()) id: string): Promise<Budget> {
    return this.budgets.get(auth.workspaceId, id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Altera o valor e a descrição (RF108).' })
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Body(new ZodValidationPipe(budgetUpdateSchema)) body: BudgetUpdateData,
  ): Promise<Budget> {
    return this.budgets.update(auth, id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<void> {
    await this.budgets.remove(auth, id);
  }

  @Post(':id/repeat')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Repete nos próximos meses sem alterar os que já têm valor (RF109).' })
  repeat(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Body(new ZodValidationPipe(budgetRepeatSchema)) body: BudgetRepeatData,
  ): Promise<BudgetRepeatResult> {
    return this.budgets.repeat(auth, id, body.months);
  }

  @Get(':id/history')
  history(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<HistoryEvent[]> {
    return this.budgets.history(auth, id);
  }
}
