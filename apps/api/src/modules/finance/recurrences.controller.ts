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
  type Recurrence,
  type RecurrenceCreateData,
  recurrenceCreateSchema,
  type RecurrenceDetail,
  type RecurrenceListQuery,
  recurrenceListQuerySchema,
  type RecurrenceUpdateData,
  recurrenceUpdateSchema,
} from '@opelaris/shared';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { CurrentAuth } from '../../common/auth/decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { RecurrencesService } from './recurrences.service.js';
import { uuidParam } from './uuid-param.js';

@ApiTags('Compras recorrentes')
@ApiBearerAuth()
@Controller('recurrences')
export class RecurrencesController {
  constructor(private readonly recurrences: RecurrencesService) {}

  @Get()
  @ApiOperation({ summary: 'Recorrências ativas, pausadas e encerradas (RF103).' })
  list(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(recurrenceListQuerySchema)) query: RecurrenceListQuery,
  ): Promise<Recurrence[]> {
    return this.recurrences.list(auth.workspaceId, query);
  }

  @Post()
  @ApiOperation({ summary: 'Cadastra compra recorrente no cartão e lança as datas até hoje.' })
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(recurrenceCreateSchema)) body: RecurrenceCreateData,
  ): Promise<RecurrenceDetail> {
    return this.recurrences.create(auth, body);
  }

  @Get(':id')
  get(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<RecurrenceDetail> {
    return this.recurrences.get(auth.workspaceId, id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Edita as próximas cobranças; as lançadas não mudam (RF099).' })
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Body(new ZodValidationPipe(recurrenceUpdateSchema)) body: RecurrenceUpdateData,
  ): Promise<RecurrenceDetail> {
    return this.recurrences.update(auth, id, body);
  }

  @Post(':id/pause')
  @HttpCode(HttpStatus.OK)
  pause(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<RecurrenceDetail> {
    return this.recurrences.pause(auth, id);
  }

  @Post(':id/resume')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Retoma da próxima data em diante, sem lançar o que caiu na pausa.' })
  resume(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<RecurrenceDetail> {
    return this.recurrences.resume(auth, id);
  }

  @Post(':id/end')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Encerra; as compras lançadas são preservadas (RF100).' })
  end(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<RecurrenceDetail> {
    return this.recurrences.end(auth, id);
  }

  @Get(':id/history')
  history(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<HistoryEvent[]> {
    return this.recurrences.history(auth, id);
  }
}
