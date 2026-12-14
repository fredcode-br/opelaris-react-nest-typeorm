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
  type Account,
  type AccountCreateData,
  type AccountList,
  type AccountUpdateData,
  type AdjustmentCreateData,
  accountCreateSchema,
  accountUpdateSchema,
  adjustmentCreateSchema,
  type HistoryEvent,
  type Statement,
  type StatementQuery,
  statementQuerySchema,
} from '@opelaris/shared';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { CurrentAuth } from '../../common/auth/decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { AccountsService } from './accounts.service.js';
import { uuidParam } from './uuid-param.js';

@ApiTags('Contas')
@ApiBearerAuth()
@Controller('accounts')
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Get()
  @ApiOperation({ summary: 'Contas com saldo atual e total consolidado.' })
  list(@CurrentAuth() auth: AuthContext): Promise<AccountList> {
    return this.accounts.list(auth.workspaceId);
  }

  @Post()
  @ApiOperation({ summary: 'Cria uma conta.' })
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(accountCreateSchema)) body: AccountCreateData,
  ): Promise<Account> {
    return this.accounts.create(auth, body);
  }

  @Get(':id')
  get(@CurrentAuth() auth: AuthContext, @Param('id', uuidParam()) id: string): Promise<Account> {
    return this.accounts.get(auth.workspaceId, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edita dados da conta (saldo inicial é imutável).' })
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Body(new ZodValidationPipe(accountUpdateSchema)) body: AccountUpdateData,
  ): Promise<Account> {
    return this.accounts.update(auth, id, body);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  archive(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<Account> {
    return this.accounts.setArchived(auth, id, true);
  }

  @Post(':id/unarchive')
  @HttpCode(HttpStatus.OK)
  unarchive(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<Account> {
    return this.accounts.setArchived(auth, id, false);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Exclui conta sem movimentações.' })
  remove(@CurrentAuth() auth: AuthContext, @Param('id', uuidParam()) id: string): Promise<void> {
    return this.accounts.remove(auth, id);
  }

  @Post(':id/adjustments')
  @ApiOperation({ summary: 'Registra ajuste de saldo com motivo.' })
  adjust(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Body(new ZodValidationPipe(adjustmentCreateSchema)) body: AdjustmentCreateData,
  ): Promise<Account> {
    return this.accounts.adjust(auth, id, body);
  }

  @Get(':id/statement')
  @ApiOperation({ summary: 'Extrato com saldo após cada movimentação.' })
  statement(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Query(new ZodValidationPipe(statementQuerySchema)) query: StatementQuery,
  ): Promise<Statement> {
    return this.accounts.statement(auth.workspaceId, id, query);
  }

  @Get(':id/history')
  history(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<HistoryEvent[]> {
    return this.accounts.history(auth, id);
  }
}
