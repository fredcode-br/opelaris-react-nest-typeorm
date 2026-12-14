import pg from 'pg';
import type { DataSourceOptions } from 'typeorm';
import type { AppConfig } from '../config/env.js';
import { migrations } from './migrations/index.js';

// Datas financeiras (tipo `date`) chegam como texto "AAAA-MM-DD", sem conversão de fuso.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);

/**
 * Opções do TypeORM compartilhadas pela aplicação e pelo executor de migrations.
 * `synchronize` fica sempre desligado: o esquema só muda por migrations versionadas.
 */
export function buildDataSourceOptions(config: AppConfig): DataSourceOptions {
  return {
    type: 'postgres',
    url: config.databaseUrl,
    ssl: config.databaseSsl ? { rejectUnauthorized: true } : false,
    synchronize: false,
    migrationsRun: false,
    migrations,
    migrationsTableName: 'migrations',
    logging: false,
    extra: {
      connectionTimeoutMillis: 5_000,
      max: 10,
    },
  };
}
