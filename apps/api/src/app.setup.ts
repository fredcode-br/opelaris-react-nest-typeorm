import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import type { AppConfig } from './config/env.js';
import { inlineScriptHashes, serveWebApp } from './web-app.js';

export const API_PREFIX = 'api/v1';

/**
 * Configuração HTTP compartilhada entre `main.ts` e os testes de integração,
 * para que os testes exercitem exatamente a mesma pilha de segurança.
 */
export function configureApp(app: NestExpressApplication, config: AppConfig): void {
  app.useLogger(app.get(Logger));
  app.setGlobalPrefix(API_PREFIX);
  if (config.trustProxy) app.set('trust proxy', 1);
  const scriptHashes = config.webDistDir ? inlineScriptHashes(config.webDistDir) : [];
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          // O index.html tem um script embutido (tema antes da primeira pintura): liberado pelo hash.
          'script-src': ["'self'", ...scriptHashes],
          // Foto de perfil: baixada com autenticação e exibida por URL blob.
          'img-src': ["'self'", 'data:', 'blob:'],
        },
      },
    }),
  );
  if (config.webDistDir) serveWebApp(app, config.webDistDir);
  app.use(cookieParser());
  app.enableCors({
    origin: config.corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Opelaris-Client', 'X-Request-Id'],
  });
  app.useBodyParser('json', { limit: '100kb' });
  app.enableShutdownHooks();

  if (config.swaggerEnabled) {
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('Opelaris API')
        .setDescription('API REST do Opelaris — Seu norte financeiro.')
        .setVersion('1.0')
        .addBearerAuth()
        .build(),
    );
    SwaggerModule.setup('api/docs', app, document);
  }
}
