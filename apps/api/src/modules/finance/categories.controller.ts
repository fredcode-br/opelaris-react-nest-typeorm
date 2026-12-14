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
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  type Category,
  type CategoryCreateData,
  type CategoryDeleteData,
  type CategoryUpdateData,
  categoryCreateSchema,
  categoryDeleteSchema,
  categoryUpdateSchema,
  type HistoryEvent,
} from '@opelaris/shared';
import type { AuthContext } from '../../common/auth/auth-context.js';
import { CurrentAuth } from '../../common/auth/decorators.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { CategoriesService } from './categories.service.js';
import { uuidParam } from './uuid-param.js';

@ApiTags('Categorias')
@ApiBearerAuth()
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @ApiOperation({ summary: 'Árvore de categorias (inclui arquivadas).' })
  list(@CurrentAuth() auth: AuthContext): Promise<Category[]> {
    return this.categories.list(auth.workspaceId);
  }

  @Post()
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodValidationPipe(categoryCreateSchema)) body: CategoryCreateData,
  ): Promise<Category> {
    return this.categories.create(auth, body);
  }

  @Get(':id')
  get(@CurrentAuth() auth: AuthContext, @Param('id', uuidParam()) id: string): Promise<Category> {
    return this.categories.get(auth.workspaceId, id);
  }

  @Put(':id')
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Body(new ZodValidationPipe(categoryUpdateSchema)) body: CategoryUpdateData,
  ): Promise<Category> {
    return this.categories.update(auth, id, body);
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.OK)
  archive(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<Category> {
    return this.categories.setArchived(auth, id, true);
  }

  @Post(':id/unarchive')
  @HttpCode(HttpStatus.OK)
  unarchive(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<Category> {
    return this.categories.setArchived(auth, id, false);
  }

  /** POST porque leva corpo (categoria de destino dos lançamentos). */
  @Post(':id/delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Exclui, reclassificando os lançamentos se houver.' })
  remove(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
    @Body(new ZodValidationPipe(categoryDeleteSchema)) body: CategoryDeleteData,
  ): Promise<void> {
    return this.categories.remove(auth, id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeUnused(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<void> {
    return this.categories.remove(auth, id, { reassignToId: null });
  }

  @Get(':id/history')
  history(
    @CurrentAuth() auth: AuthContext,
    @Param('id', uuidParam()) id: string,
  ): Promise<HistoryEvent[]> {
    return this.categories.history(auth, id);
  }
}
