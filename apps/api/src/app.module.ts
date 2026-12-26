import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { AUTH_RATE_LIMITED_KEY } from './common/auth/decorators.js';
import { buildPinoHttpOptions } from './common/logging/logger.options.js';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { APP_CONFIG, AppConfigModule } from './config/app-config.module.js';
import type { AppConfig } from './config/env.js';
import { DatabaseModule } from './database/database.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { DemoModule } from './modules/demo/demo.module.js';
import { FinanceModule } from './modules/finance/finance.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { MailModule } from './modules/mail/mail.module.js';
import { StorageModule } from './modules/storage/storage.module.js';
import { WhatsAppModule } from './modules/whatsapp/whatsapp.module.js';

@Module({
  imports: [
    AppConfigModule,
    LoggerModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({ pinoHttp: buildPinoHttpOptions(config) }),
    }),
    ThrottlerModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        throttlers: [
          // Limite global por IP.
          { name: 'default', ttl: 60_000, limit: config.rateLimitPerMinute },
          // Limite estrito só nas rotas marcadas com @AuthRateLimited (login, cadastro, recuperação).
          {
            name: 'auth',
            ttl: 60_000,
            limit: config.auth.rateLimitPerMinute,
            skipIf: (context) =>
              Reflect.getMetadata(AUTH_RATE_LIMITED_KEY, context.getHandler()) !== true,
          },
        ],
      }),
    }),
    DatabaseModule,
    MailModule,
    WhatsAppModule,
    StorageModule,
    AuditModule,
    HealthModule,
    AuthModule,
    FinanceModule,
    DemoModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
export class AppModule {}
