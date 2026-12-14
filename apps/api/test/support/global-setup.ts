import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { loadConfig } from '../../src/config/env.js';
import { buildDataSourceOptions } from '../../src/database/data-source.js';
import { applyTestEnv } from './test-env.js';

/**
 * Antes da suíte: prova que todas as migrations aplicam E revertem, e deixa
 * o banco de testes no esquema mais recente.
 */
export default async function globalSetup(): Promise<void> {
  applyTestEnv();
  const dataSource = new DataSource(buildDataSourceOptions(loadConfig()));
  await dataSource.initialize();
  try {
    await dataSource.runMigrations({ transaction: 'each' });
    for (let i = 0; i < dataSource.migrations.length; i += 1) {
      await dataSource.undoLastMigration({ transaction: 'each' });
    }
    await dataSource.runMigrations({ transaction: 'each' });
  } finally {
    await dataSource.destroy();
  }
}
