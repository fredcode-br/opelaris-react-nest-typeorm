import type { MigrationInterface, QueryRunner } from 'typeorm';

type Item = [name: string, icon?: string];
export interface Root {
  type: 'expense' | 'income';
  name: string;
  color: string;
  icon: string;
  /** "Outros" (RN017): criada pelo sistema, sempre disponível. */
  system?: boolean;
  children?: Item[];
}

/** Lista definida pelo PO (Q-40). Sem ícone próprio, a subcategoria usa o da principal. */
export const DEFAULTS: Root[] = [
  { type: 'income', name: 'Salário', color: 'emerald', icon: 'briefcase' },
  { type: 'income', name: 'Hora Extra', color: 'amber', icon: 'trending-up' },
  { type: 'income', name: 'Freelancer', color: 'teal', icon: 'laptop' },
  { type: 'income', name: 'Renda Extra', color: 'sky', icon: 'hand-coins' },
  { type: 'income', name: 'Outros', color: 'slate', icon: 'circle-ellipsis', system: true },
  {
    type: 'expense',
    name: 'Alimentação',
    color: 'orange',
    icon: 'utensils',
    children: [
      ['Supermercado', 'shopping-cart'],
      ['Restaurante'],
      ['Delivery', 'smartphone'],
      ['Lanches', 'store'],
      ['Padaria', 'store'],
      ['Café', 'coffee'],
      ['Bebidas', 'coffee'],
    ],
  },
  {
    type: 'expense',
    name: 'Habitação',
    color: 'blue',
    icon: 'house',
    children: [
      ['Aluguel'],
      ['Financiamento', 'landmark'],
      ['Condomínio'],
      ['IPTU', 'receipt'],
      ['Manutenção', 'wrench'],
      ['Segurança', 'shield'],
      ['Seguro', 'shield'],
    ],
  },
  {
    type: 'expense',
    name: 'Despesas Domésticas',
    color: 'teal',
    icon: 'sofa',
    children: [
      ['Água', 'droplet'],
      ['Energia', 'zap'],
      ['Gás', 'fuel'],
      ['Internet', 'wifi'],
      ['Limpeza', 'shopping-basket'],
      ['Móveis'],
      ['Eletrodomésticos', 'store'],
      ['Equipamentos', 'wrench'],
      ['Manutenção', 'wrench'],
    ],
  },
  {
    type: 'expense',
    name: 'Necessidades Básicas',
    color: 'amber',
    icon: 'shopping-basket',
    children: [
      ['Alimentação', 'utensils'],
      ['Higiene Pessoal', 'droplet'],
      ['Roupas', 'shirt'],
      ['Medicamentos', 'pill'],
      ['Transporte', 'bus'],
      ['Produtos de Limpeza'],
    ],
  },
  {
    type: 'expense',
    name: 'Transporte',
    color: 'sky',
    icon: 'bus',
    children: [
      ['Combustível', 'fuel'],
      ['Pedágio', 'receipt'],
      ['Estacionamento', 'car'],
      ['Transporte Público', 'bus'],
      ['Aplicativos', 'smartphone'],
      ['Táxi', 'car'],
    ],
  },
  {
    type: 'expense',
    name: 'Veículos',
    color: 'violet',
    icon: 'car',
    children: [
      ['Combustível', 'fuel'],
      ['Pedágio', 'receipt'],
      ['Estacionamento'],
      ['Manutenção', 'wrench'],
      ['Seguro', 'shield'],
      ['IPVA', 'receipt'],
      ['Licenciamento', 'receipt'],
      ['Multas', 'receipt'],
      ['Lavagem', 'droplet'],
      ['Acessórios', 'shopping-bag'],
    ],
  },
  {
    type: 'expense',
    name: 'Saúde',
    color: 'rose',
    icon: 'heart-pulse',
    children: [
      ['Consultas'],
      ['Exames'],
      ['Medicamentos', 'pill'],
      ['Plano de Saúde'],
      ['Odontologia'],
      ['Terapia'],
      ['Cirurgias'],
    ],
  },
  {
    type: 'expense',
    name: 'Bem-Estar',
    color: 'emerald',
    icon: 'flower-2',
    children: [
      ['Academia', 'dumbbell'],
      ['Esportes', 'dumbbell'],
      ['Terapia', 'heart-pulse'],
      ['Massagem'],
      ['Suplementos', 'pill'],
      ['Cuidados Pessoais'],
    ],
  },
  {
    type: 'expense',
    name: 'Beleza',
    color: 'pink',
    icon: 'scissors',
    children: [
      ['Cabelo'],
      ['Barbearia'],
      ['Manicure'],
      ['Cosméticos', 'shopping-bag'],
      ['Perfumes', 'shopping-bag'],
      ['Estética', 'flower-2'],
      ['Cuidados Pessoais', 'flower-2'],
    ],
  },
  {
    type: 'expense',
    name: 'Vestuário',
    color: 'violet',
    icon: 'shirt',
    children: [
      ['Roupas'],
      ['Calçados', 'shopping-bag'],
      ['Acessórios', 'shopping-bag'],
      ['Roupas Íntimas'],
      ['Ajustes e Reparos', 'scissors'],
    ],
  },
  {
    type: 'expense',
    name: 'Educação',
    color: 'violet',
    icon: 'graduation-cap',
    children: [
      ['Faculdade'],
      ['Cursos', 'book-open'],
      ['Livros', 'book-open'],
      ['Material Escolar', 'book-open'],
      ['Certificações'],
      ['Idiomas', 'book-open'],
      ['Assinaturas', 'repeat'],
    ],
  },
  {
    type: 'expense',
    name: 'Trabalho',
    color: 'blue',
    icon: 'briefcase',
    children: [
      ['Alimentação', 'utensils'],
      ['Transporte', 'bus'],
      ['Equipamentos', 'wrench'],
      ['Tecnologia', 'laptop'],
      ['Softwares', 'laptop'],
      ['Cursos', 'graduation-cap'],
      ['Material de Escritório'],
    ],
  },
  {
    type: 'expense',
    name: 'Tecnologia',
    color: 'sky',
    icon: 'laptop',
    children: [
      ['Computadores'],
      ['Celulares', 'smartphone'],
      ['Equipamentos', 'wrench'],
      ['Acessórios', 'shopping-bag'],
      ['Softwares'],
      ['Manutenção', 'wrench'],
      ['Assinaturas', 'repeat'],
    ],
  },
  {
    type: 'expense',
    name: 'Lazer',
    color: 'pink',
    icon: 'gamepad-2',
    children: [
      ['Cinema', 'film'],
      ['Jogos'],
      ['Shows', 'film'],
      ['Festas', 'gift'],
      ['Passeios', 'car'],
      ['Restaurantes', 'utensils'],
      ['Hobbies', 'heart'],
      ['Streaming', 'film'],
    ],
  },
  {
    type: 'expense',
    name: 'Date',
    color: 'rose',
    icon: 'heart',
    children: [
      ['Restaurante', 'utensils'],
      ['Cinema', 'film'],
      ['Passeios', 'car'],
      ['Presentes', 'gift'],
      ['Hospedagem', 'bed'],
      ['Transporte', 'bus'],
      ['Viagens', 'plane'],
      ['Delivery', 'smartphone'],
    ],
  },
  {
    type: 'expense',
    name: 'Viagens',
    color: 'teal',
    icon: 'plane',
    children: [
      ['Passagens'],
      ['Hospedagem', 'bed'],
      ['Alimentação', 'utensils'],
      ['Transporte', 'bus'],
      ['Combustível', 'fuel'],
      ['Pedágio', 'receipt'],
      ['Passeios', 'car'],
      ['Seguro', 'shield'],
      ['Compras', 'shopping-bag'],
    ],
  },
  {
    type: 'expense',
    name: 'Planos e Assinaturas',
    color: 'teal',
    icon: 'repeat',
    children: [
      ['Internet', 'wifi'],
      ['Telefonia', 'smartphone'],
      ['Streaming', 'film'],
      ['Softwares', 'laptop'],
      ['Academia', 'dumbbell'],
      ['Jogos', 'gamepad-2'],
      ['Armazenamento em Nuvem', 'laptop'],
      ['Plano de Saúde', 'heart-pulse'],
    ],
  },
  {
    type: 'expense',
    name: 'Segurança',
    color: 'slate',
    icon: 'shield',
    children: [
      ['Seguro Residencial', 'house'],
      ['Seguro Veicular', 'car'],
      ['Seguro de Vida', 'heart-pulse'],
      ['Monitoramento'],
      ['Equipamentos', 'wrench'],
      ['Manutenção', 'wrench'],
    ],
  },
  {
    type: 'expense',
    name: 'Presentes e Doações',
    color: 'amber',
    icon: 'gift',
    children: [
      ['Presentes'],
      ['Doações', 'hand-coins'],
      ['Caridade', 'heart'],
      ['Aniversários'],
      ['Datas Comemorativas'],
      ['Ajuda Familiar', 'hand-coins'],
    ],
  },
  {
    type: 'expense',
    name: 'Dívidas e Empréstimos',
    color: 'orange',
    icon: 'hand-coins',
    children: [
      ['Empréstimos'],
      ['Financiamentos', 'landmark'],
      ['Parcelamentos', 'credit-card'],
      ['Juros', 'percent'],
      ['Renegociações', 'receipt'],
    ],
  },
  {
    type: 'expense',
    name: 'Taxas e Impostos',
    color: 'slate',
    icon: 'landmark',
    children: [
      ['Taxas Bancárias'],
      ['Anuidade', 'credit-card'],
      ['Impostos', 'receipt'],
      ['IOF', 'percent'],
      ['IPTU', 'house'],
      ['IPVA', 'car'],
      ['Tarifas', 'receipt'],
      ['Multas', 'receipt'],
    ],
  },
  {
    type: 'expense',
    name: 'Investimentos',
    color: 'emerald',
    icon: 'trending-up',
    children: [
      ['Reserva de Emergência', 'piggy-bank'],
      ['Renda Fixa'],
      ['Renda Variável'],
      ['Previdência', 'landmark'],
      ['Criptomoedas'],
    ],
  },
  {
    type: 'expense',
    name: 'Outros',
    color: 'slate',
    icon: 'circle-ellipsis',
    system: true,
    children: [['Imprevistos'], ['Despesas Diversas'], ['Ajustes'], ['Não Classificado']],
  },
];

interface Conversion {
  type: 'expense' | 'income';
  parent: string | null;
  name: string;
  color: string;
  icon: string;
  /** Destino na lista nova; ausente quando não há equivalente. */
  to?: [parent: string | null, name: string];
}

/** Categorias padrão antigas (Q-10), com a aparência original, e o destino de cada uma. */
const CONVERSIONS: Conversion[] = [
  {
    type: 'expense',
    parent: null,
    name: 'Moradia',
    color: 'blue',
    icon: 'house',
    to: [null, 'Habitação'],
  },
  {
    type: 'expense',
    parent: 'Moradia',
    name: 'Aluguel',
    color: 'blue',
    icon: 'house',
    to: ['Habitação', 'Aluguel'],
  },
  {
    type: 'expense',
    parent: 'Moradia',
    name: 'Condomínio',
    color: 'blue',
    icon: 'house',
    to: ['Habitação', 'Condomínio'],
  },
  {
    type: 'expense',
    parent: 'Moradia',
    name: 'Energia',
    color: 'blue',
    icon: 'zap',
    to: ['Despesas Domésticas', 'Energia'],
  },
  {
    type: 'expense',
    parent: 'Moradia',
    name: 'Água',
    color: 'blue',
    icon: 'droplet',
    to: ['Despesas Domésticas', 'Água'],
  },
  {
    type: 'expense',
    parent: 'Moradia',
    name: 'Internet',
    color: 'blue',
    icon: 'wifi',
    to: ['Despesas Domésticas', 'Internet'],
  },
  {
    type: 'expense',
    parent: 'Alimentação',
    name: 'Restaurantes',
    color: 'orange',
    icon: 'utensils',
    to: ['Alimentação', 'Restaurante'],
  },
  {
    type: 'expense',
    parent: 'Transporte',
    name: 'Transporte público',
    color: 'sky',
    icon: 'bus',
    to: ['Transporte', 'Transporte Público'],
  },
  {
    type: 'expense',
    parent: 'Transporte',
    name: 'Manutenção',
    color: 'sky',
    icon: 'wrench',
    to: ['Veículos', 'Manutenção'],
  },
  {
    type: 'expense',
    parent: 'Saúde',
    name: 'Plano de saúde',
    color: 'rose',
    icon: 'heart-pulse',
    to: ['Saúde', 'Plano de Saúde'],
  },
  {
    type: 'expense',
    parent: 'Saúde',
    name: 'Farmácia',
    color: 'rose',
    icon: 'pill',
    to: ['Saúde', 'Medicamentos'],
  },
  { type: 'expense', parent: null, name: 'Compras', color: 'amber', icon: 'shopping-bag' },
  {
    type: 'expense',
    parent: null,
    name: 'Assinaturas',
    color: 'teal',
    icon: 'repeat',
    to: [null, 'Planos e Assinaturas'],
  },
  {
    type: 'expense',
    parent: null,
    name: 'Tarifas bancárias',
    color: 'slate',
    icon: 'landmark',
    to: ['Taxas e Impostos', 'Taxas Bancárias'],
  },
  {
    type: 'expense',
    parent: null,
    name: 'Juros e encargos',
    color: 'slate',
    icon: 'percent',
    to: ['Dívidas e Empréstimos', 'Juros'],
  },
  {
    type: 'expense',
    parent: null,
    name: 'Impostos',
    color: 'slate',
    icon: 'receipt',
    to: ['Taxas e Impostos', 'Impostos'],
  },
  {
    type: 'income',
    parent: null,
    name: 'Trabalho autônomo',
    color: 'teal',
    icon: 'laptop',
    to: [null, 'Freelancer'],
  },
  { type: 'income', parent: null, name: 'Vendas', color: 'sky', icon: 'store' },
  { type: 'income', parent: null, name: 'Serviços', color: 'blue', icon: 'wrench' },
  { type: 'income', parent: null, name: 'Rendimentos', color: 'violet', icon: 'trending-up' },
  { type: 'income', parent: null, name: 'Reembolsos', color: 'amber', icon: 'undo-2' },
];

const sql = (value: string | null) => (value === null ? 'NULL' : `'${value}'`);

/** (ord, type, parent_name, name, color, icon, is_system) */
export const categoryRows = (roots: Root[]) =>
  roots
    .flatMap((root) => [
      { ...root, parent: null as string | null, system: root.system ?? false },
      ...(root.children ?? []).map(([name, icon]) => ({
        type: root.type,
        name,
        color: root.color,
        icon: icon ?? root.icon,
        parent: root.name as string | null,
        system: false,
      })),
    ])
    .map(
      (row, index) =>
        `(${index}, ${sql(row.type)}, ${sql(row.parent)}::text, ${sql(row.name)}, ${sql(row.color)}, ${sql(row.icon)}, ${row.system})`,
    )
    .join(',\n');

const CONVERSION_ROWS = CONVERSIONS.map(
  ({ type, parent, name, color, icon, to }) =>
    `(${[type, parent, name, color, icon, to?.[0] ?? null, to?.[1] ?? null].map((value) => `${sql(value)}::text`).join(', ')})`,
).join(',\n');

/** Ícones que não existiam antes desta versão. */
const NEW_ICONS = [
  'scissors',
  'heart',
  'shield',
  'coffee',
  'sofa',
  'shopping-basket',
  'flower-2',
  'hand-coins',
  'bed',
  'film',
];

/**
 * Novas categorias padrão (Q-40). Nos ambientes existentes, as categorias padrão antigas viram as
 * equivalentes da lista nova (mesmo id: lançamentos, limites e recorrências acompanham). As sem
 * equivalente são arquivadas se não tiverem uso. O que o usuário criou ou renomeou não muda.
 */
export class DefaultCategories1799107200000 implements MigrationInterface {
  name = 'DefaultCategories1799107200000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE FUNCTION default_categories() RETURNS TABLE (
        ord integer, type text, parent_name text, name text, color text, icon text, is_system boolean
      ) LANGUAGE sql IMMUTABLE AS $$
        SELECT * FROM (VALUES
          ${categoryRows(DEFAULTS)}
        ) AS t
      $$
    `);
    // Só cria o que falta: serve para o cadastro e para os ambientes existentes.
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION seed_default_categories(target_workspace uuid) RETURNS void LANGUAGE sql AS $$
        INSERT INTO categories (workspace_id, type, name, color, icon, is_system)
          SELECT target_workspace, d.type, d.name, d.color, d.icon, d.is_system
            FROM default_categories() d
           WHERE d.parent_name IS NULL
           ORDER BY d.ord
          ON CONFLICT DO NOTHING;
        INSERT INTO categories (workspace_id, parent_id, type, name, color, icon)
          SELECT target_workspace, p.id, d.type, d.name, d.color, d.icon
            FROM default_categories() d
            JOIN categories p ON p.workspace_id = target_workspace AND p.type = d.type
                             AND p.parent_id IS NULL AND lower(p.name) = lower(d.parent_name)
           ORDER BY d.ord
          ON CONFLICT DO NOTHING;
      $$
    `);

    // Antigas ainda com o nome e a superior originais, com o estado anterior para o histórico.
    await queryRunner.query(`
      CREATE TEMPORARY TABLE category_conversions ON COMMIT DROP AS
      SELECT c.id, c.workspace_id, c.type, c.name AS old_name, c.parent_id AS old_parent_id,
             m.color AS old_color, m.icon AS old_icon, m.to_parent, m.to_name
        FROM (VALUES
          ${CONVERSION_ROWS}
        ) AS m (type, parent, name, color, icon, to_parent, to_name)
        JOIN categories c ON c.type = m.type AND c.name = m.name AND NOT c.is_system
        LEFT JOIN categories p ON p.id = c.parent_id
       WHERE p.name IS NOT DISTINCT FROM m.parent
    `);
    // Principais primeiro; se o usuário já tem uma com o nome novo, a antiga fica como está.
    await queryRunner.query(`
      UPDATE categories c SET name = m.to_name, updated_at = now(), version = c.version + 1
        FROM category_conversions m
       WHERE c.id = m.id AND m.to_name IS NOT NULL AND m.to_parent IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM categories o
            WHERE o.workspace_id = c.workspace_id AND o.type = c.type AND o.parent_id IS NULL
              AND o.id <> c.id AND lower(o.name) = lower(m.to_name))
    `);
    await queryRunner.query(`
      INSERT INTO categories (workspace_id, type, name, color, icon)
      SELECT w.id, d.type, d.name, d.color, d.icon
        FROM workspaces w CROSS JOIN default_categories() d
       WHERE d.parent_name IS NULL AND NOT d.is_system
      ON CONFLICT DO NOTHING
    `);
    // Uma principal com subcategorias não pode virar subcategoria (RF023): fica como está.
    await queryRunner.query(`
      UPDATE categories c
         SET name = m.to_name, parent_id = p.id,
             color = CASE WHEN c.color = m.old_color THEN d.color ELSE c.color END,
             icon = CASE WHEN c.icon = m.old_icon THEN d.icon ELSE c.icon END,
             updated_at = now(), version = c.version + 1
        FROM category_conversions m
        JOIN categories p ON p.workspace_id = m.workspace_id AND p.type = m.type
                         AND p.parent_id IS NULL AND lower(p.name) = lower(m.to_parent)
        JOIN default_categories() d ON d.type = m.type AND d.parent_name = m.to_parent
                                   AND d.name = m.to_name
       WHERE c.id = m.id AND (c.name <> m.to_name OR c.parent_id IS DISTINCT FROM p.id)
         AND NOT EXISTS (SELECT 1 FROM categories k WHERE k.parent_id = c.id)
         AND NOT EXISTS (
           SELECT 1 FROM categories o
            WHERE o.parent_id = p.id AND o.id <> c.id AND lower(o.name) = lower(m.to_name))
    `);
    await queryRunner.query('SELECT seed_default_categories(id) FROM workspaces');

    // O que está na lista fica disponível, mesmo que tivesse sido arquivado antes.
    await queryRunner.query(`
      WITH revived AS (
        UPDATE categories c SET archived_at = NULL, updated_at = now(), version = c.version + 1
          FROM default_categories() d
         WHERE c.archived_at IS NOT NULL AND c.type = d.type AND lower(c.name) = lower(d.name)
           AND (SELECT lower(p.name) FROM categories p WHERE p.id = c.parent_id)
               IS NOT DISTINCT FROM lower(d.parent_name)
        RETURNING c.id, c.workspace_id
      )
      INSERT INTO audit_events (workspace_id, entity_type, entity_id, action)
      SELECT workspace_id, 'category', id, 'unarchived' FROM revived
    `);
    await queryRunner.query(`
      INSERT INTO audit_events (workspace_id, entity_type, entity_id, action, changes)
      SELECT c.workspace_id, 'category', c.id, 'updated',
             CASE WHEN c.name <> m.old_name
                  THEN jsonb_build_object('name', jsonb_build_object('from', m.old_name, 'to', c.name))
                  ELSE '{}'::jsonb END
             || CASE WHEN c.parent_id IS DISTINCT FROM m.old_parent_id
                  THEN jsonb_build_object('parentId', jsonb_build_object('from', m.old_parent_id, 'to', c.parent_id))
                  ELSE '{}'::jsonb END
        FROM category_conversions m JOIN categories c ON c.id = m.id
       WHERE c.name <> m.old_name OR c.parent_id IS DISTINCT FROM m.old_parent_id
    `);
    // Antigas que não entraram na lista: saem das opções só se nunca foram usadas.
    await queryRunner.query(`
      WITH archived AS (
        UPDATE categories c SET archived_at = now(), updated_at = now(), version = c.version + 1
          FROM category_conversions m
         WHERE c.id = m.id AND c.archived_at IS NULL
           AND c.name = m.old_name AND c.parent_id IS NOT DISTINCT FROM m.old_parent_id
           AND NOT EXISTS (
             SELECT 1 FROM default_categories() d
              WHERE d.type = c.type AND lower(d.name) = lower(c.name)
                AND lower(d.parent_name) IS NOT DISTINCT FROM
                    (SELECT lower(p.name) FROM categories p WHERE p.id = c.parent_id))
           AND NOT EXISTS (SELECT 1 FROM categories k WHERE k.parent_id = c.id)
           AND NOT EXISTS (SELECT 1 FROM transactions t WHERE t.category_id = c.id)
           AND NOT EXISTS (SELECT 1 FROM purchases t WHERE t.category_id = c.id)
           AND NOT EXISTS (SELECT 1 FROM invoice_items t WHERE t.category_id = c.id)
           AND NOT EXISTS (SELECT 1 FROM recurrences t WHERE t.category_id = c.id)
           AND NOT EXISTS (SELECT 1 FROM budgets t WHERE t.category_id = c.id)
        RETURNING c.id, c.workspace_id
      )
      INSERT INTO audit_events (workspace_id, entity_type, entity_id, action)
      SELECT workspace_id, 'category', id, 'archived' FROM archived
    `);
    await queryRunner.query('DROP TABLE category_conversions');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // As categorias ficam como estão (são válidas na versão anterior e podem ter lançamentos);
    // só os ícones novos, que ela não conhece, são trocados.
    await queryRunner.query('UPDATE categories SET icon = $1 WHERE icon = ANY($2)', [
      'circle-ellipsis',
      NEW_ICONS,
    ]);
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION seed_default_categories(target_workspace uuid) RETURNS void LANGUAGE plpgsql AS $$
      DECLARE
        item record;
        parent uuid;
      BEGIN
        FOR item IN
          SELECT * FROM (VALUES
            (1, 'expense', 'Moradia', NULL, 'blue', 'house'),
            (2, 'expense', 'Aluguel', 'Moradia', 'blue', 'house'),
            (3, 'expense', 'Condomínio', 'Moradia', 'blue', 'house'),
            (4, 'expense', 'Energia', 'Moradia', 'blue', 'zap'),
            (5, 'expense', 'Água', 'Moradia', 'blue', 'droplet'),
            (6, 'expense', 'Internet', 'Moradia', 'blue', 'wifi'),
            (7, 'expense', 'Alimentação', NULL, 'orange', 'utensils'),
            (8, 'expense', 'Supermercado', 'Alimentação', 'orange', 'shopping-cart'),
            (9, 'expense', 'Restaurantes', 'Alimentação', 'orange', 'utensils'),
            (10, 'expense', 'Delivery', 'Alimentação', 'orange', 'smartphone'),
            (11, 'expense', 'Padaria', 'Alimentação', 'orange', 'store'),
            (12, 'expense', 'Transporte', NULL, 'sky', 'car'),
            (13, 'expense', 'Combustível', 'Transporte', 'sky', 'fuel'),
            (14, 'expense', 'Transporte público', 'Transporte', 'sky', 'bus'),
            (15, 'expense', 'Aplicativos', 'Transporte', 'sky', 'smartphone'),
            (16, 'expense', 'Manutenção', 'Transporte', 'sky', 'wrench'),
            (17, 'expense', 'Saúde', NULL, 'rose', 'heart-pulse'),
            (18, 'expense', 'Plano de saúde', 'Saúde', 'rose', 'heart-pulse'),
            (19, 'expense', 'Farmácia', 'Saúde', 'rose', 'pill'),
            (20, 'expense', 'Consultas', 'Saúde', 'rose', 'heart-pulse'),
            (21, 'expense', 'Educação', NULL, 'violet', 'graduation-cap'),
            (22, 'expense', 'Lazer', NULL, 'pink', 'gamepad-2'),
            (23, 'expense', 'Compras', NULL, 'amber', 'shopping-bag'),
            (24, 'expense', 'Assinaturas', NULL, 'teal', 'repeat'),
            (25, 'expense', 'Tarifas bancárias', NULL, 'slate', 'landmark'),
            (26, 'expense', 'Juros e encargos', NULL, 'slate', 'percent'),
            (27, 'expense', 'Impostos', NULL, 'slate', 'receipt'),
            (28, 'income', 'Salário', NULL, 'emerald', 'briefcase'),
            (29, 'income', 'Trabalho autônomo', NULL, 'teal', 'laptop'),
            (30, 'income', 'Vendas', NULL, 'sky', 'store'),
            (31, 'income', 'Serviços', NULL, 'blue', 'wrench'),
            (32, 'income', 'Rendimentos', NULL, 'violet', 'trending-up'),
            (33, 'income', 'Reembolsos', NULL, 'amber', 'undo-2')
          ) AS t (ord, type, name, parent_name, color, icon)
          ORDER BY ord
        LOOP
          parent := NULL;
          IF item.parent_name IS NOT NULL THEN
            SELECT id INTO parent FROM categories
              WHERE workspace_id = target_workspace AND type = item.type
                AND parent_id IS NULL AND name = item.parent_name;
          END IF;
          INSERT INTO categories (workspace_id, parent_id, type, name, color, icon)
            VALUES (target_workspace, parent, item.type, item.name, item.color, item.icon);
        END LOOP;

        -- "Outros" (RN017): sempre disponível, um por tipo.
        INSERT INTO categories (workspace_id, type, name, color, icon, is_system) VALUES
          (target_workspace, 'expense', 'Outros', 'slate', 'circle-ellipsis', true),
          (target_workspace, 'income', 'Outros', 'slate', 'circle-ellipsis', true);
      END
      $$
    `);
    await queryRunner.query('DROP FUNCTION default_categories()');
  }
}
