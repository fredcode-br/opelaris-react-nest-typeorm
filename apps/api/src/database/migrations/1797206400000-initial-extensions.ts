import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Extensões usadas pelo modelo de dados:
 * - citext: e-mails sem diferenciar maiúsculas/minúsculas;
 * - pg_trgm: pesquisa por trechos em descrição e observações (RF036).
 * Ambas são "trusted" no PostgreSQL 13+, então o dono do banco pode criá-las.
 */
export class InitialExtensions1797206400000 implements MigrationInterface {
  name = 'InitialExtensions1797206400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS citext');
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS pg_trgm');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP EXTENSION IF EXISTS pg_trgm');
    await queryRunner.query('DROP EXTENSION IF EXISTS citext');
  }
}
