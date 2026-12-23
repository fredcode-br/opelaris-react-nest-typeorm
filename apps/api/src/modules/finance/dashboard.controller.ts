import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type CategoryFact,
  type DashboardFactsQuery,
  dashboardFactsQuerySchema,
  type DashboardQuery,
  type DashboardSummary,
  dashboardQuerySchema,
  type Evolution,
  type EvolutionQuery,
  evolutionQuerySchema,
  type Forecast,
  type ForecastQuery,
  forecastQuerySchema,
  type Upcoming,
  type UpcomingQuery,
  upcomingQuerySchema,
} from '@opelaris/shared';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { CurrentAuth } from '../../common/auth/decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { DashboardService } from './dashboard.service.js';

@ApiTags('Dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Indicadores do mês com filtros e comparação (RF050–RF055, RF058).' })
  summary(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(dashboardQuerySchema)) query: DashboardQuery,
  ): Promise<DashboardSummary> {
    return this.dashboard.summary(auth.workspaceId, query);
  }

  @Get('facts')
  @ApiOperation({ summary: 'Lançamentos que compõem um indicador do dashboard (RF060).' })
  facts(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(dashboardFactsQuerySchema)) query: DashboardFactsQuery,
  ): Promise<CategoryFact[]> {
    return this.dashboard.facts(auth.workspaceId, query);
  }

  @Get('evolution')
  @ApiOperation({ summary: 'Receitas, despesas e saldo de fim de mês dos últimos meses (RF054).' })
  evolution(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(evolutionQuerySchema)) query: EvolutionQuery,
  ): Promise<Evolution> {
    return this.dashboard.evolution(auth.workspaceId, query);
  }

  @Get('forecast')
  @ApiOperation({ summary: 'Previsão de saldo em 30, 90, 180 ou 365 dias (RF056, RN020).' })
  forecast(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(forecastQuerySchema)) query: ForecastQuery,
  ): Promise<Forecast> {
    return this.dashboard.forecast(auth.workspaceId, query);
  }

  @Get('upcoming')
  @ApiOperation({ summary: 'Contas e faturas atrasadas e a vencer (RF057).' })
  upcoming(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(upcomingQuerySchema)) query: UpcomingQuery,
  ): Promise<Upcoming> {
    return this.dashboard.upcoming(auth.workspaceId, query);
  }
}
