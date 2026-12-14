import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { loadConfig } from '../config/env.js';
import { buildDataSourceOptions } from './data-source.js';

/**
 * Executor de migrations: `node dist/database/migrate.js up|down|status`.
 * Usa o build compilado, sem ts-node, para funcionar igual em dev, CI e produção.
 */
const command = process.argv[2];
const dataSource = new DataSource(buildDataSourceOptions(loadConfig()));

await dataSource.initialize();
try {
  switch (command) {
    case 'up': {
      const executed = await dataSource.runMigrations({ transaction: 'each' });
      console.info(
        executed.length === 0
          ? 'Nenhuma migration pendente.'
          : `Migrations aplicadas: ${executed.map((migration) => migration.name).join(', ')}`,
      );
      break;
    }
    case 'down':
      await dataSource.undoLastMigration({ transaction: 'each' });
      console.info('Última migration revertida.');
      break;
    case 'status': {
      const pending = await dataSource.showMigrations();
      console.info(pending ? 'Há migrations pendentes.' : 'Banco atualizado.');
      break;
    }
    default:
      console.error('Uso: migrate.js up | down | status');
      process.exitCode = 1;
  }
} finally {
  await dataSource.destroy();
}
