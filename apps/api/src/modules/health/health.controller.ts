import { Controller, Get, HttpStatus } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { HealthResponse } from '@opelaris/shared';
import { DataSource } from 'typeorm';
import { Public } from '../../common/auth/decorators.js';
import { AppException } from '../../common/exceptions/app.exception.js';

@ApiTags('Sistema')
@SkipThrottle()
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly dataSource: DataSource) {}

  @Get()
  @ApiOperation({ summary: 'Verifica se a API e o banco de dados estão disponíveis.' })
  @ApiOkResponse({ description: 'API e banco disponíveis.' })
  @ApiServiceUnavailableResponse({ description: 'Banco de dados indisponível.' })
  async check(): Promise<HealthResponse> {
    try {
      await this.dataSource.query('SELECT 1');
    } catch {
      throw new AppException(
        'SERVICE_UNAVAILABLE',
        'Serviço temporariamente indisponível. Tente novamente em instantes.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return { status: 'ok', database: 'up', timestamp: new Date().toISOString() };
  }
}
