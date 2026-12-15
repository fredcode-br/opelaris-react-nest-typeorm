import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type CategoryAnalysis,
  type CategoryAnalysisQuery,
  type CategoryFact,
  categoryAnalysisQuerySchema,
  categoryEntriesQuerySchema,
} from '@opelaris/shared';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { CurrentAuth } from '../../common/auth/decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { AnalyticsService } from './analytics.service.js';
import { uuidParam } from './uuid-param.js';

@ApiTags('Planejamento')
@ApiBearerAuth()
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('categories')
  @ApiOperation({ summary: 'Gastos ou receitas por categoria e subcategoria no mês (RF133).' })
  categories(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(categoryAnalysisQuerySchema)) query: CategoryAnalysisQuery,
  ): Promise<CategoryAnalysis> {
    return this.analytics.categories(auth.workspaceId, query);
  }

  @Get('categories/:id/entries')
  @ApiOperation({ summary: 'Lançamentos que compõem a categoria no mês (detalhamento).' })
  entries(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Query(new ZodValidationPipe(categoryEntriesQuerySchema)) query: { month: string },
  ): Promise<CategoryFact[]> {
    return this.analytics.entries(auth.workspaceId, id, query.month);
  }
}
