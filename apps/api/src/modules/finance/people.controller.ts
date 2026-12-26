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
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type PersonCreateData,
  personCreateSchema,
  type PersonDetail,
  type PersonList,
  type PersonUpdateData,
  personUpdateSchema,
} from '@opelaris/shared';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { CurrentAuth } from '../../common/auth/decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { PeopleService } from './people.service.js';
import { uuidParam } from './uuid-param.js';

@ApiTags('Pessoas')
@ApiBearerAuth()
@Controller('people')
export class PeopleController {
  constructor(private readonly people: PeopleService) {}

  @Get()
  @ApiOperation({ summary: 'Pessoas, com o total em aberto, e a situação dos lembretes.' })
  list(@CurrentAuth() auth: AuthContext): Promise<PersonList> {
    return this.people.list(auth);
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(personCreateSchema)) body: PersonCreateData,
  ): Promise<PersonDetail> {
    return this.people.create(auth, body);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Pessoa com o que está em aberto e os lembretes enviados.' })
  get(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<PersonDetail> {
    return this.people.get(auth.workspaceId, id);
  }

  @Patch(':id')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Body(new ZodValidationPipe(personUpdateSchema)) body: PersonUpdateData,
  ): Promise<PersonDetail> {
    return this.people.update(auth, id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Exclui a pessoa; as movimentações dela ficam sem pessoa.' })
  remove(@CurrentAuth() auth: AuthContext, @Param('id', uuidParam()) id: string): Promise<void> {
    return this.people.remove(auth, id);
  }
}
