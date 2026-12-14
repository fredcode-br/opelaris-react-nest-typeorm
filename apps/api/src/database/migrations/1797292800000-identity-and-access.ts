import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Identidade e acesso (plano §9.1): usuários, ambientes (workspaces), vínculos,
 * sessões com rotação de refresh token, tokens de e-mail e eventos de auditoria.
 *
 * - Toda exclusão de usuário apaga em cascata o ambiente e os dados pessoais (Q-9, LGPD).
 * - Tokens e refresh tokens são guardados só como hash SHA-256 (nunca em texto).
 * - Cada refresh token é uma linha; linhas da mesma `family_id` formam uma sessão.
 *   Reapresentar um token já rotacionado revoga a família inteira (detecção de roubo).
 */
export class IdentityAndAccess1797292800000 implements MigrationInterface {
  name = 'IdentityAndAccess1797292800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        full_name varchar(120) NOT NULL,
        email citext NOT NULL,
        phone varchar(16) NOT NULL,
        password_hash text NOT NULL,
        email_verified_at timestamptz,
        avatar_key varchar(100),
        timezone varchar(64) NOT NULL DEFAULT 'America/Sao_Paulo',
        terms_accepted_at timestamptz NOT NULL,
        privacy_policy_version varchar(20) NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        version integer NOT NULL DEFAULT 1,
        CONSTRAINT users_email_unique UNIQUE (email),
        CONSTRAINT users_phone_e164 CHECK (phone ~ '^\\+55[1-9]{2}[0-9]{8,9}$')
      )
    `);

    await queryRunner.query(`
      CREATE TABLE workspaces (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name varchar(120) NOT NULL,
        currency char(3) NOT NULL DEFAULT 'BRL',
        owner_user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT workspaces_currency_brl CHECK (currency = 'BRL')
      )
    `);
    await queryRunner.query('CREATE INDEX workspaces_owner_idx ON workspaces (owner_user_id)');

    await queryRunner.query(`
      CREATE TABLE memberships (
        workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        role varchar(20) NOT NULL DEFAULT 'owner',
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (workspace_id, user_id),
        CONSTRAINT memberships_role_valid CHECK (role IN ('owner'))
      )
    `);
    await queryRunner.query('CREATE INDEX memberships_user_idx ON memberships (user_id)');

    await queryRunner.query(`
      CREATE TABLE sessions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        family_id uuid NOT NULL,
        user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        workspace_id uuid NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
        refresh_token_hash char(64) NOT NULL,
        persistent boolean NOT NULL,
        user_agent varchar(255),
        created_at timestamptz NOT NULL DEFAULT now(),
        last_used_at timestamptz NOT NULL DEFAULT now(),
        expires_at timestamptz NOT NULL,
        rotated_at timestamptz,
        revoked_at timestamptz,
        revoked_reason varchar(30),
        CONSTRAINT sessions_token_hash_unique UNIQUE (refresh_token_hash)
      )
    `);
    await queryRunner.query('CREATE INDEX sessions_family_idx ON sessions (family_id)');
    await queryRunner.query('CREATE INDEX sessions_user_idx ON sessions (user_id)');

    await queryRunner.query(`
      CREATE TABLE user_tokens (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        purpose varchar(20) NOT NULL,
        token_hash char(64) NOT NULL,
        new_email citext,
        expires_at timestamptz NOT NULL,
        used_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT user_tokens_hash_unique UNIQUE (token_hash),
        CONSTRAINT user_tokens_purpose_valid
          CHECK (purpose IN ('verify_email', 'reset_password', 'change_email')),
        CONSTRAINT user_tokens_new_email_only_for_change
          CHECK ((purpose = 'change_email') = (new_email IS NOT NULL))
      )
    `);
    await queryRunner.query(
      'CREATE INDEX user_tokens_user_purpose_idx ON user_tokens (user_id, purpose)',
    );

    await queryRunner.query(`
      CREATE TABLE audit_events (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        workspace_id uuid REFERENCES workspaces (id) ON DELETE CASCADE,
        actor_user_id uuid REFERENCES users (id) ON DELETE SET NULL,
        entity_type varchar(40) NOT NULL,
        entity_id uuid,
        action varchar(40) NOT NULL,
        changes jsonb,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      'CREATE INDEX audit_events_entity_idx ON audit_events (workspace_id, entity_type, entity_id)',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE IF EXISTS audit_events');
    await queryRunner.query('DROP TABLE IF EXISTS user_tokens');
    await queryRunner.query('DROP TABLE IF EXISTS sessions');
    await queryRunner.query('DROP TABLE IF EXISTS memberships');
    await queryRunner.query('DROP TABLE IF EXISTS workspaces');
    await queryRunner.query('DROP TABLE IF EXISTS users');
  }
}
