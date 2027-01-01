import type { MigrationInterface, QueryRunner } from 'typeorm';
import { categoryRows, DEFAULTS, type Root } from './1799107200000-default-categories.js';

const MERGED: Root = {
  type: 'expense',
  name: 'Veículos e Transporte',
  color: 'sky',
  icon: 'car',
  children: [
    ['Combustível', 'fuel'],
    ['Pedágio', 'receipt'],
    ['Estacionamento'],
    ['Transporte Público', 'bus'],
    ['Aplicativos', 'smartphone'],
    ['Táxi'],
    ['Manutenção', 'wrench'],
    ['Seguro', 'shield'],
    ['IPVA', 'receipt'],
    ['Licenciamento', 'receipt'],
    ['Multas', 'receipt'],
    ['Lavagem', 'droplet'],
    ['Acessórios', 'shopping-bag'],
  ],
};

/** A lista da Q-40 com "Transporte" e "Veículos" numa só. */
export const DEFAULTS_Q41 = DEFAULTS.filter((root) => root.name !== 'Veículos').map((root) =>
  root.name === 'Transporte' ? MERGED : root,
);

export const defaultCategories = (roots: Root[]) => `
  CREATE OR REPLACE FUNCTION default_categories() RETURNS TABLE (
    ord integer, type text, parent_name text, name text, color text, icon text, is_system boolean
  ) LANGUAGE sql IMMUTABLE AS $$
    SELECT * FROM (VALUES
      ${categoryRows(roots)}
    ) AS t
  $$
`;

/** Função temporária: passa tudo de uma categoria para outra e remove a primeira. */
export const CREATE_MERGE_CATEGORY = `
      CREATE FUNCTION pg_temp.merge_category(source_id uuid, target_id uuid) RETURNS void
      LANGUAGE plpgsql AS $$
      DECLARE
        source categories%ROWTYPE;
        moved integer := 0;
        affected integer;
        item record;
      BEGIN
        SELECT * INTO source FROM categories WHERE id = source_id;
        FOR item IN SELECT * FROM (VALUES
          ('transactions', 'transaction'), ('purchases', 'purchase'), ('recurrences', 'recurrence')
        ) AS t (table_name, entity) LOOP
          EXECUTE format(
            'WITH changed AS (
               UPDATE %I SET category_id = $1, updated_at = now(), version = version + 1
                WHERE category_id = $2 RETURNING id, workspace_id
             )
             INSERT INTO audit_events (workspace_id, entity_type, entity_id, action, changes)
             SELECT workspace_id, %L, id, ''updated'', jsonb_build_object(
                      ''categoryId'', jsonb_build_object(''from'', $2, ''to'', $1))
               FROM changed', item.table_name, item.entity)
            USING target_id, source_id;
          GET DIAGNOSTICS affected = ROW_COUNT;
          moved := moved + affected;
        END LOOP;
        UPDATE invoice_items SET category_id = target_id WHERE category_id = source_id;

        -- Limite nas duas no mesmo mês: vale a soma, no registro que fica.
        UPDATE budgets b
           SET amount_cents = b.amount_cents + o.amount_cents, updated_at = now(), version = b.version + 1
          FROM budgets o
         WHERE b.category_id = target_id AND o.category_id = source_id
           AND o.month = b.month AND o.kind = b.kind;
        UPDATE budgets o SET category_id = target_id, updated_at = now(), version = o.version + 1
         WHERE o.category_id = source_id
           AND NOT EXISTS (SELECT 1 FROM budgets b
                            WHERE b.category_id = target_id AND b.month = o.month AND b.kind = o.kind);

        IF source.archived_at IS NULL THEN
          UPDATE categories SET archived_at = NULL, updated_at = now(), version = version + 1
           WHERE id = target_id AND archived_at IS NOT NULL;
        END IF;
        IF moved > 0 THEN
          INSERT INTO audit_events (workspace_id, entity_type, entity_id, action, changes)
          VALUES (source.workspace_id, 'category', target_id, 'reassigned',
                  jsonb_build_object('count', moved, 'fromName', source.name));
        END IF;
        DELETE FROM categories WHERE id = source_id;
      END
      $$
`;

/**
 * Junta "Transporte" e "Veículos" em "Veículos e Transporte" (Q-41), também nas contas existentes.
 * Subcategorias repetidas viram uma: lançamentos, compras, faturas e recorrências passam para a que
 * fica, e limites das duas no mesmo mês são somados. Nada que tenha valor é apagado.
 */
export class VehiclesAndTransport1799193600000 implements MigrationInterface {
  name = 'VehiclesAndTransport1799193600000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(defaultCategories(DEFAULTS_Q41));

    await queryRunner.query(CREATE_MERGE_CATEGORY);
    await queryRunner.query(`
      DO $$
      DECLARE
        target record;
        source record;
        child record;
        twin uuid;
      BEGIN
        -- A que fica: a que já tiver o nome novo; senão "Transporte"; senão "Veículos".
        FOR target IN
          SELECT DISTINCT ON (workspace_id) * FROM categories
           WHERE type = 'expense' AND parent_id IS NULL
             AND lower(name) IN ('veículos e transporte', 'transporte', 'veículos')
           ORDER BY workspace_id,
                    array_position(ARRAY['veículos e transporte', 'transporte', 'veículos'], lower(name)::text)
        LOOP
          FOR source IN
            SELECT * FROM categories
             WHERE workspace_id = target.workspace_id AND type = 'expense' AND parent_id IS NULL
               AND lower(name) IN ('transporte', 'veículos') AND id <> target.id
          LOOP
            FOR child IN SELECT * FROM categories WHERE parent_id = source.id LOOP
              SELECT id INTO twin FROM categories
               WHERE parent_id = target.id AND lower(name) = lower(child.name);
              IF twin IS NULL THEN
                UPDATE categories SET parent_id = target.id, updated_at = now(), version = version + 1
                 WHERE id = child.id;
                INSERT INTO audit_events (workspace_id, entity_type, entity_id, action, changes)
                VALUES (child.workspace_id, 'category', child.id, 'updated', jsonb_build_object(
                          'parentId', jsonb_build_object('from', source.id, 'to', target.id)));
              ELSE
                PERFORM pg_temp.merge_category(child.id, twin);
              END IF;
            END LOOP;
            PERFORM pg_temp.merge_category(source.id, target.id);
          END LOOP;
          IF target.name <> 'Veículos e Transporte' THEN
            UPDATE categories SET name = 'Veículos e Transporte', updated_at = now(), version = version + 1
             WHERE id = target.id;
            INSERT INTO audit_events (workspace_id, entity_type, entity_id, action, changes)
            VALUES (target.workspace_id, 'category', target.id, 'updated', jsonb_build_object(
                      'name', jsonb_build_object('from', target.name, 'to', 'Veículos e Transporte')));
          END IF;
          -- As subcategorias acompanham a cor da principal quando ainda têm a cor padrão.
          UPDATE categories c SET color = p.color
            FROM categories p
           WHERE p.id = target.id AND c.parent_id = p.id AND c.color IN ('sky', 'violet')
             AND c.color <> p.color;
        END LOOP;
      END
      $$
    `);
    await queryRunner.query('DROP FUNCTION pg_temp.merge_category(uuid, uuid)');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // A junção fica: não dá para saber de qual das duas veio cada lançamento.
    await queryRunner.query(defaultCategories(DEFAULTS));
  }
}
