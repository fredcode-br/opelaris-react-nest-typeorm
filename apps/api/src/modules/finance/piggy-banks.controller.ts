import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type HistoryEvent,
  type PiggyBank,
  type PiggyBankCreateData,
  piggyBankCreateSchema,
  type PiggyBankDetail,
  type PiggyBankListQuery,
  piggyBankListQuerySchema,
  type PiggyBankMoveData,
  piggyBankMoveSchema,
  type PiggyBankUpdateData,
  piggyBankUpdateSchema,
} from '@opelaris/shared';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { CurrentAuth } from '../../common/auth/decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { PiggyBanksService } from './piggy-banks.service.js';
import { uuidParam } from './uuid-param.js';

@ApiTags('Cofrinhos')
@ApiBearerAuth()
@Controller('piggy-banks')
export class PiggyBanksController {
  constructor(private readonly piggyBanks: PiggyBanksService) {}

  @Get()
  @ApiOperation({ summary: 'Cofrinhos com o valor guardado, abertos primeiro.' })
  list(
    @CurrentAuth() auth: AuthContext,
    @Query(new ZodValidationPipe(piggyBankListQuerySchema)) query: PiggyBankListQuery,
  ): Promise<PiggyBank[]> {
    return this.piggyBanks.list(auth.workspaceId, query);
  }

  @Post()
  @ApiOperation({ summary: 'Cria um cofrinho dentro de uma conta.' })
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(piggyBankCreateSchema)) body: PiggyBankCreateData,
  ): Promise<PiggyBankDetail> {
    return this.piggyBanks.create(auth, body);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Cofrinho com as movimentações mais recentes.' })
  get(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<PiggyBankDetail> {
    return this.piggyBanks.get(auth.workspaceId, id);
  }

  @Patch(':id')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Body(new ZodValidationPipe(piggyBankUpdateSchema)) body: PiggyBankUpdateData,
  ): Promise<PiggyBankDetail> {
    return this.piggyBanks.update(auth, id, body);
  }

  @Post(':id/deposit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Guarda dinheiro livre da conta. O saldo da conta não muda.' })
  deposit(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Body(new ZodValidationPipe(piggyBankMoveSchema)) body: PiggyBankMoveData,
  ): Promise<PiggyBankDetail> {
    return this.piggyBanks.deposit(auth, id, body);
  }

  @Post(':id/withdraw')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resgata: o valor volta a ficar livre na conta.' })
  withdraw(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Body(new ZodValidationPipe(piggyBankMoveSchema)) body: PiggyBankMoveData,
  ): Promise<PiggyBankDetail> {
    return this.piggyBanks.withdraw(auth, id, body);
  }

  @Post(':id/close')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Encerra e resgata tudo o que estava guardado.' })
  close(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<PiggyBankDetail> {
    return this.piggyBanks.close(auth, id);
  }

  @Post(':id/reopen')
  @HttpCode(HttpStatus.OK)
  reopen(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<PiggyBankDetail> {
    return this.piggyBanks.reopen(auth, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Exclui cofrinho que nunca foi usado.' })
  remove(@CurrentAuth() auth: AuthContext, @Param('id', uuidParam()) id: string): Promise<void> {
    return this.piggyBanks.remove(auth, id);
  }

  @Get(':id/history')
  history(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<HistoryEvent[]> {
    return this.piggyBanks.history(auth, id);
  }
}
