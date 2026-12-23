import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Etapa 8 — ambiente demonstrativo (RF131, RN031, Q-25).
 *
 * Usuário de demonstração = usuário comum marcado com `is_demo` e prazo de expiração.
 * Excluir o usuário apaga ambiente, sessões e dados em cascata (mesmo caminho da exclusão de conta).
 */
export class Demo1797724800000 implements MigrationInterface {
  name = 'Demo1797724800000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE users
        ADD COLUMN is_demo boolean NOT NULL DEFAULT false,
        ADD COLUMN demo_expires_at timestamptz,
        ADD CONSTRAINT users_demo_expiration CHECK (is_demo = (demo_expires_at IS NOT NULL))
    `);
    await queryRunner.query(
      'CREATE INDEX users_demo_expires_idx ON users (demo_expires_at) WHERE is_demo',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // Demonstrações não existem antes desta migration: apaga-as para não virarem contas comuns.
    await queryRunner.query('DELETE FROM users WHERE is_demo');
    await queryRunner.query('DROP INDEX users_demo_expires_idx');
    await queryRunner.query(`
      ALTER TABLE users
        DROP CONSTRAINT users_demo_expiration,
        DROP COLUMN demo_expires_at,
        DROP COLUMN is_demo
    `);
  }
}
