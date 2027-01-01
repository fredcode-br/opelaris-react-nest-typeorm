import type { MigrationInterface, QueryRunner } from 'typeorm';
import type { Root } from './1799107200000-default-categories.js';
import { defaultCategories, DEFAULTS_Q41 } from './1799193600000-vehicles-and-transport.js';

const PLANS: Root[] = [
  {
    type: 'expense',
    name: 'Planos e Assinaturas Essenciais',
    color: 'blue',
    icon: 'wifi',
    children: [
      ['Internet'],
      ['Telefonia Móvel', 'smartphone'],
      ['Telefonia Fixa', 'house'],
      ['Plano de Saúde', 'heart-pulse'],
      ['Plano Odontológico', 'heart-pulse'],
      ['Armazenamento em Nuvem', 'laptop'],
      ['Softwares de Trabalho', 'briefcase'],
      ['Segurança e Monitoramento', 'shield'],
      ['Outros', 'circle-ellipsis'],
    ],
  },
  {
    type: 'expense',
    name: 'Planos e Assinaturas Opcionais',
    color: 'violet',
    icon: 'film',
    children: [
      ['Streaming de Vídeo'],
      ['Streaming de Música', 'smartphone'],
      ['Jogos', 'gamepad-2'],
      ['Inteligência Artificial', 'laptop'],
      ['Softwares', 'laptop'],
      ['Academia', 'dumbbell'],
      ['Aplicativos', 'smartphone'],
      ['Clubes de Benefícios', 'gift'],
      ['Conteúdo e Entretenimento', 'book-open'],
      ['Outros', 'circle-ellipsis'],
    ],
  },
];

/** Logo depois de "Planos e Assinaturas", que continua na lista. */
export const DEFAULTS_Q42 = DEFAULTS_Q41.flatMap((root) =>
  root.name === 'Planos e Assinaturas' ? [root, ...PLANS] : [root],
);

/** Acrescenta as categorias de planos essenciais e opcionais (Q-42) às contas existentes. */
export class EssentialAndOptionalPlans1799280000000 implements MigrationInterface {
  name = 'EssentialAndOptionalPlans1799280000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(defaultCategories(DEFAULTS_Q42));
    // Só as duas novas: o resto da lista o usuário pode já ter mudado ou excluído.
    const names = PLANS.map((root) => root.name);
    await queryRunner.query(
      `INSERT INTO categories (workspace_id, type, name, color, icon)
       SELECT w.id, d.type, d.name, d.color, d.icon
         FROM workspaces w CROSS JOIN default_categories() d
        WHERE d.parent_name IS NULL AND d.name = ANY($1)
       ON CONFLICT DO NOTHING`,
      [names],
    );
    await queryRunner.query(
      `INSERT INTO categories (workspace_id, parent_id, type, name, color, icon)
       SELECT p.workspace_id, p.id, d.type, d.name, d.color, d.icon
         FROM default_categories() d
         JOIN categories p ON p.type = d.type AND p.parent_id IS NULL
                          AND lower(p.name) = lower(d.parent_name)
        WHERE d.parent_name = ANY($1)
       ON CONFLICT DO NOTHING`,
      [names],
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // As categorias criadas ficam: são válidas na versão anterior e podem ter lançamentos.
    await queryRunner.query(defaultCategories(DEFAULTS_Q41));
  }
}
