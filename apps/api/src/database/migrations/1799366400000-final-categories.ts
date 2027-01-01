import type { MigrationInterface, QueryRunner } from 'typeorm';
import type { Root } from './1799107200000-default-categories.js';
import {
  CREATE_MERGE_CATEGORY,
  defaultCategories,
} from './1799193600000-vehicles-and-transport.js';
import { DEFAULTS_Q42 } from './1799280000000-essential-and-optional-plans.js';

/** Lista final definida pelo PO (Q-43). Sem ícone próprio, a subcategoria usa o da principal. */
const DEFAULTS_Q43: Root[] = [
  {
    type: 'expense',
    name: 'Alimentação',
    color: 'orange',
    icon: 'utensils',
    children: [
      ['Bebidas', 'coffee'],
      ['Café', 'coffee'],
      ['Delivery', 'smartphone'],
      ['Lanches', 'store'],
      ['Padaria', 'store'],
      ['Restaurante'],
      ['Supermercado', 'shopping-cart'],
    ],
  },
  {
    type: 'expense',
    name: 'Beleza e Cuidados Pessoais',
    color: 'pink',
    icon: 'scissors',
    children: [
      ['Barbearia'],
      ['Cabelo'],
      ['Cosméticos', 'shopping-bag'],
      ['Estética', 'flower-2'],
      ['Higiene Pessoal', 'droplet'],
      ['Manicure'],
      ['Perfumes', 'shopping-bag'],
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
      ['Massagem'],
      ['Suplementos', 'pill'],
    ],
  },
  {
    type: 'expense',
    name: 'Casa e Moradia',
    color: 'blue',
    icon: 'house',
    children: [
      ['Água', 'droplet'],
      ['Aluguel'],
      ['Condomínio'],
      ['Eletrodomésticos', 'store'],
      ['Energia', 'zap'],
      ['Equipamentos Domésticos', 'wrench'],
      ['Financiamento Imobiliário', 'landmark'],
      ['Gás', 'fuel'],
      ['Internet', 'wifi'],
      ['IPTU', 'receipt'],
      ['Limpeza', 'shopping-basket'],
      ['Manutenção Residencial', 'wrench'],
      ['Móveis', 'sofa'],
    ],
  },
  {
    type: 'expense',
    name: 'Compras',
    color: 'amber',
    icon: 'shopping-bag',
    children: [
      ['Artigos Diversos'],
      ['Compras Internacionais', 'plane'],
      ['Decoração', 'sofa'],
      ['Utilidades', 'shopping-basket'],
      ['Outros Produtos', 'circle-ellipsis'],
    ],
  },
  {
    type: 'expense',
    name: 'Date',
    color: 'rose',
    icon: 'heart',
    children: [
      ['Cinema a Dois', 'film'],
      ['Delivery a Dois', 'smartphone'],
      ['Hospedagem Romântica', 'bed'],
      ['Passeios a Dois', 'car'],
      ['Presentes Românticos', 'gift'],
      ['Restaurante a Dois', 'utensils'],
      ['Transporte do Date', 'bus'],
      ['Viagens a Dois', 'plane'],
    ],
  },
  {
    type: 'expense',
    name: 'Dívidas e Empréstimos',
    color: 'orange',
    icon: 'hand-coins',
    children: [
      ['Empréstimos Pessoais'],
      ['Juros', 'percent'],
      ['Outros Financiamentos', 'landmark'],
      ['Parcelamentos de Dívidas', 'credit-card'],
      ['Renegociações', 'receipt'],
    ],
  },
  {
    type: 'expense',
    name: 'Educação',
    color: 'violet',
    icon: 'graduation-cap',
    children: [
      ['Assinaturas Educacionais', 'repeat'],
      ['Certificações'],
      ['Cursos', 'book-open'],
      ['Faculdade'],
      ['Idiomas', 'book-open'],
      ['Livros', 'book-open'],
      ['Material Escolar', 'book-open'],
    ],
  },
  {
    type: 'expense',
    name: 'Empréstimos a Terceiros',
    color: 'amber',
    icon: 'hand-coins',
    children: [
      ['Cartão de Crédito Emprestado', 'credit-card'],
      ['Compras para Terceiros', 'shopping-bag'],
      ['Contas Pagas para Terceiros', 'receipt'],
      ['Despesas Compartilhadas'],
      ['Dinheiro Emprestado', 'wallet'],
    ],
  },
  {
    type: 'expense',
    name: 'Investimentos',
    color: 'emerald',
    icon: 'trending-up',
    children: [
      ['Criptomoedas'],
      ['Previdência Privada', 'landmark'],
      ['Renda Fixa'],
      ['Renda Variável'],
      ['Reserva de Emergência', 'piggy-bank'],
    ],
  },
  {
    type: 'expense',
    name: 'Lazer',
    color: 'pink',
    icon: 'gamepad-2',
    children: [
      ['Cinema', 'film'],
      ['Festas', 'gift'],
      ['Hobbies', 'heart'],
      ['Jogos'],
      ['Passeios', 'car'],
      ['Shows', 'film'],
    ],
  },
  {
    type: 'expense',
    name: 'Outros',
    color: 'slate',
    icon: 'circle-ellipsis',
    system: true,
    children: [['Ajustes'], ['Despesas Diversas'], ['Imprevistos'], ['Não Classificado']],
  },
  {
    type: 'expense',
    name: 'Planos e Assinaturas',
    color: 'teal',
    icon: 'repeat',
    children: [
      ['Armazenamento em Nuvem', 'laptop'],
      ['Assinaturas Digitais'],
      ['Clubes de Benefícios', 'gift'],
      ['Softwares por Assinatura', 'laptop'],
      ['Streaming', 'film'],
      ['Telefonia', 'smartphone'],
    ],
  },
  {
    type: 'expense',
    name: 'Presentes e Doações',
    color: 'amber',
    icon: 'gift',
    children: [
      ['Ajuda Familiar', 'hand-coins'],
      ['Aniversários'],
      ['Datas Comemorativas'],
      ['Doações', 'hand-coins'],
      ['Outros Presentes'],
    ],
  },
  {
    type: 'expense',
    name: 'Saúde',
    color: 'rose',
    icon: 'heart-pulse',
    children: [
      ['Cirurgias'],
      ['Consultas'],
      ['Exames'],
      ['Medicamentos', 'pill'],
      ['Odontologia'],
      ['Plano de Saúde'],
      ['Terapia'],
    ],
  },
  {
    type: 'expense',
    name: 'Segurança e Seguros',
    color: 'slate',
    icon: 'shield',
    children: [
      ['Equipamentos de Segurança', 'wrench'],
      ['Manutenção de Segurança', 'wrench'],
      ['Monitoramento'],
      ['Seguro de Vida', 'heart-pulse'],
      ['Seguro Residencial', 'house'],
      ['Seguro Veicular', 'car'],
      ['Outros Seguros'],
    ],
  },
  {
    type: 'expense',
    name: 'Taxas e Impostos',
    color: 'slate',
    icon: 'landmark',
    children: [
      ['Anuidade', 'credit-card'],
      ['Impostos Gerais', 'receipt'],
      ['IOF', 'percent'],
      ['IPTU', 'house'],
      ['IPVA', 'car'],
      ['Multas Gerais', 'receipt'],
      ['Tarifas Bancárias'],
      ['Taxas Administrativas', 'receipt'],
    ],
  },
  {
    type: 'expense',
    name: 'Tecnologia',
    color: 'sky',
    icon: 'laptop',
    children: [
      ['Acessórios Tecnológicos', 'shopping-bag'],
      ['Celulares', 'smartphone'],
      ['Computadores'],
      ['Equipamentos Eletrônicos', 'wrench'],
      ['Manutenção de Eletrônicos', 'wrench'],
      ['Softwares de Compra Única'],
    ],
  },
  {
    type: 'expense',
    name: 'Trabalho',
    color: 'blue',
    icon: 'briefcase',
    children: [
      ['Alimentação Profissional', 'utensils'],
      ['Capacitação Profissional', 'graduation-cap'],
      ['Equipamentos Profissionais', 'wrench'],
      ['Material de Escritório'],
      ['Serviços Profissionais'],
      ['Transporte Profissional', 'bus'],
    ],
  },
  {
    type: 'expense',
    name: 'Veículos e Transporte',
    color: 'sky',
    icon: 'car',
    children: [
      ['Acessórios Veiculares', 'shopping-bag'],
      ['Aplicativos de Transporte', 'smartphone'],
      ['Combustível', 'fuel'],
      ['Estacionamento'],
      ['Financiamento Veicular', 'landmark'],
      ['Lavagem', 'droplet'],
      ['Licenciamento', 'receipt'],
      ['Manutenção Veicular', 'wrench'],
      ['Multas de Trânsito', 'receipt'],
      ['Pedágio', 'receipt'],
      ['Táxi'],
      ['Transporte Público', 'bus'],
    ],
  },
  {
    type: 'expense',
    name: 'Vestuário',
    color: 'violet',
    icon: 'shirt',
    children: [
      ['Acessórios de Moda', 'shopping-bag'],
      ['Ajustes e Reparos', 'scissors'],
      ['Calçados', 'shopping-bag'],
      ['Roupas'],
      ['Roupas Íntimas'],
    ],
  },
  {
    type: 'expense',
    name: 'Viagens',
    color: 'teal',
    icon: 'plane',
    children: [
      ['Alimentação em Viagem', 'utensils'],
      ['Bagagem', 'briefcase'],
      ['Combustível em Viagem', 'fuel'],
      ['Compras em Viagem', 'shopping-bag'],
      ['Hospedagem', 'bed'],
      ['Pacotes Turísticos'],
      ['Passagens'],
      ['Passeios Turísticos', 'car'],
      ['Pedágios em Viagem', 'receipt'],
      ['Seguro Viagem', 'shield'],
      ['Transporte em Viagem', 'bus'],
    ],
  },
  {
    type: 'income',
    name: 'Empréstimos',
    color: 'orange',
    icon: 'landmark',
    children: [['Cartão', 'credit-card'], ['Dinheiro Físico', 'wallet'], ['Empréstimo Bancário']],
  },
  {
    type: 'income',
    name: 'Empréstimos a Terceiros',
    color: 'amber',
    icon: 'hand-coins',
    children: [
      ['Devolução de Cartão Emprestado', 'credit-card'],
      ['Devolução de Compras para Terceiros', 'shopping-bag'],
      ['Devolução de Contas Pagas', 'receipt'],
      ['Devolução de Despesas Compartilhadas'],
      ['Devolução de Dinheiro Emprestado', 'wallet'],
    ],
  },
  { type: 'income', name: 'Freelancer', color: 'teal', icon: 'laptop' },
  { type: 'income', name: 'Hora Extra', color: 'amber', icon: 'trending-up' },
  {
    type: 'income',
    name: 'Outros',
    color: 'slate',
    icon: 'circle-ellipsis',
    system: true,
    children: [['Ajustes de Saldo'], ['Receitas Não Classificadas']],
  },
  {
    type: 'income',
    name: 'Reembolsos',
    color: 'amber',
    icon: 'undo-2',
    children: [
      ['Cashback', 'percent'],
      ['Estornos'],
      ['Reembolsos Médicos', 'heart-pulse'],
      ['Reembolsos Profissionais', 'briefcase'],
      ['Outros Reembolsos'],
    ],
  },
  {
    type: 'income',
    name: 'Renda Extra',
    color: 'sky',
    icon: 'hand-coins',
    children: [
      ['Bonificações', 'gift'],
      ['Comissões', 'percent'],
      ['Gratificações'],
      ['Premiações', 'gift'],
    ],
  },
  {
    type: 'income',
    name: 'Rendimentos',
    color: 'violet',
    icon: 'trending-up',
    children: [
      ['Dividendos'],
      ['Juros', 'percent'],
      ['Rendimentos de Conta', 'landmark'],
      ['Rendimentos de Investimentos'],
    ],
  },
  { type: 'income', name: 'Salário', color: 'emerald', icon: 'briefcase' },
  {
    type: 'income',
    name: 'Serviços',
    color: 'blue',
    icon: 'wrench',
    children: [['Consultorias', 'briefcase'], ['Prestação de Serviços'], ['Serviços Técnicos']],
  },
  {
    type: 'income',
    name: 'Vendas',
    color: 'sky',
    icon: 'store',
    children: [
      ['Bens Pessoais', 'house'],
      ['Produtos', 'shopping-bag'],
      ['Revendas', 'repeat'],
    ],
  },
];

type Move = [from: string, to: string];

/**
 * Para onde vai cada categoria que sai da lista. Subcategoria sem linha própria, de uma principal
 * que sai, vai para a mesma subcategoria da principal nova (ou continua com o nome, dentro dela).
 */
const EXPENSE_MOVES: Move[] = [
  ['Habitação', 'Casa e Moradia'],
  ['Habitação › Financiamento', 'Casa e Moradia › Financiamento Imobiliário'],
  ['Habitação › Manutenção', 'Casa e Moradia › Manutenção Residencial'],
  ['Habitação › Segurança', 'Segurança e Seguros'],
  ['Habitação › Seguro', 'Segurança e Seguros › Seguro Residencial'],
  ['Despesas Domésticas', 'Casa e Moradia'],
  ['Despesas Domésticas › Equipamentos', 'Casa e Moradia › Equipamentos Domésticos'],
  ['Despesas Domésticas › Manutenção', 'Casa e Moradia › Manutenção Residencial'],
  ['Necessidades Básicas', 'Outros › Não Classificado'],
  ['Necessidades Básicas › Alimentação', 'Alimentação'],
  ['Necessidades Básicas › Higiene Pessoal', 'Beleza e Cuidados Pessoais › Higiene Pessoal'],
  ['Necessidades Básicas › Medicamentos', 'Saúde › Medicamentos'],
  ['Necessidades Básicas › Produtos de Limpeza', 'Casa e Moradia › Limpeza'],
  ['Necessidades Básicas › Roupas', 'Vestuário › Roupas'],
  ['Necessidades Básicas › Transporte', 'Veículos e Transporte'],
  ['Beleza', 'Beleza e Cuidados Pessoais'],
  ['Beleza › Cuidados Pessoais', 'Beleza e Cuidados Pessoais'],
  ['Cuidados Pessoais', 'Beleza e Cuidados Pessoais'],
  ['Cuidados Pessoais › Cabelo e Barbearia', 'Beleza e Cuidados Pessoais › Cabelo'],
  ['Bem-Estar › Cuidados Pessoais', 'Beleza e Cuidados Pessoais'],
  ['Bem-Estar › Terapia', 'Saúde › Terapia'],
  ['Date › Cinema', 'Date › Cinema a Dois'],
  ['Date › Delivery', 'Date › Delivery a Dois'],
  ['Date › Hospedagem', 'Date › Hospedagem Romântica'],
  ['Date › Passeios', 'Date › Passeios a Dois'],
  ['Date › Presentes', 'Date › Presentes Românticos'],
  ['Date › Restaurante', 'Date › Restaurante a Dois'],
  ['Date › Transporte', 'Date › Transporte do Date'],
  ['Date › Viagens', 'Date › Viagens a Dois'],
  ['Dívidas e Empréstimos › Empréstimos', 'Dívidas e Empréstimos › Empréstimos Pessoais'],
  ['Dívidas e Empréstimos › Financiamentos', 'Dívidas e Empréstimos › Outros Financiamentos'],
  ['Dívidas e Empréstimos › Parcelamentos', 'Dívidas e Empréstimos › Parcelamentos de Dívidas'],
  ['Educação › Assinaturas', 'Educação › Assinaturas Educacionais'],
  ['Investimentos › Previdência', 'Investimentos › Previdência Privada'],
  ['Lazer › Alimentação', 'Alimentação'],
  ['Lazer › Restaurantes', 'Alimentação › Restaurante'],
  ['Lazer › Streaming', 'Planos e Assinaturas › Streaming'],
  ['Planos e Assinaturas › Academia', 'Bem-Estar › Academia'],
  ['Planos e Assinaturas › Internet', 'Casa e Moradia › Internet'],
  ['Planos e Assinaturas › Jogos', 'Lazer › Jogos'],
  ['Planos e Assinaturas › Plano de Saúde', 'Saúde › Plano de Saúde'],
  ['Planos e Assinaturas › Softwares', 'Planos e Assinaturas › Softwares por Assinatura'],
  ['Planos e Assinaturas Essenciais', 'Planos e Assinaturas'],
  ['Planos e Assinaturas Essenciais › Internet', 'Casa e Moradia › Internet'],
  ['Planos e Assinaturas Essenciais › Telefonia Móvel', 'Planos e Assinaturas › Telefonia'],
  ['Planos e Assinaturas Essenciais › Telefonia Fixa', 'Planos e Assinaturas › Telefonia'],
  ['Planos e Assinaturas Essenciais › Plano de Saúde', 'Saúde › Plano de Saúde'],
  ['Planos e Assinaturas Essenciais › Plano Odontológico', 'Saúde › Odontologia'],
  [
    'Planos e Assinaturas Essenciais › Softwares de Trabalho',
    'Planos e Assinaturas › Softwares por Assinatura',
  ],
  [
    'Planos e Assinaturas Essenciais › Segurança e Monitoramento',
    'Segurança e Seguros › Monitoramento',
  ],
  ['Planos e Assinaturas Essenciais › Outros', 'Planos e Assinaturas'],
  ['Planos e Assinaturas Opcionais', 'Planos e Assinaturas'],
  ['Planos e Assinaturas Opcionais › Streaming de Vídeo', 'Planos e Assinaturas › Streaming'],
  ['Planos e Assinaturas Opcionais › Streaming de Música', 'Planos e Assinaturas › Streaming'],
  ['Planos e Assinaturas Opcionais › Jogos', 'Lazer › Jogos'],
  [
    'Planos e Assinaturas Opcionais › Inteligência Artificial',
    'Planos e Assinaturas › Assinaturas Digitais',
  ],
  ['Planos e Assinaturas Opcionais › Softwares', 'Planos e Assinaturas › Softwares por Assinatura'],
  ['Planos e Assinaturas Opcionais › Academia', 'Bem-Estar › Academia'],
  ['Planos e Assinaturas Opcionais › Aplicativos', 'Planos e Assinaturas › Assinaturas Digitais'],
  [
    'Planos e Assinaturas Opcionais › Conteúdo e Entretenimento',
    'Planos e Assinaturas › Assinaturas Digitais',
  ],
  ['Planos e Assinaturas Opcionais › Outros', 'Planos e Assinaturas'],
  ['Presentes', 'Presentes e Doações › Outros Presentes'],
  ['Presentes e Doações › Caridade', 'Presentes e Doações › Doações'],
  ['Presentes e Doações › Presentes', 'Presentes e Doações › Outros Presentes'],
  ['Segurança', 'Segurança e Seguros'],
  ['Segurança › Equipamentos', 'Segurança e Seguros › Equipamentos de Segurança'],
  ['Segurança › Manutenção', 'Segurança e Seguros › Manutenção de Segurança'],
  ['Taxas e Impostos › Impostos', 'Taxas e Impostos › Impostos Gerais'],
  ['Taxas e Impostos › Multas', 'Taxas e Impostos › Multas Gerais'],
  ['Taxas e Impostos › Taxas Bancárias', 'Taxas e Impostos › Tarifas Bancárias'],
  ['Taxas e Impostos › Tarifas', 'Taxas e Impostos › Tarifas Bancárias'],
  ['Tecnologia › Acessórios', 'Tecnologia › Acessórios Tecnológicos'],
  ['Tecnologia › Assinaturas', 'Planos e Assinaturas › Assinaturas Digitais'],
  ['Tecnologia › Equipamentos', 'Tecnologia › Equipamentos Eletrônicos'],
  ['Tecnologia › Manutenção', 'Tecnologia › Manutenção de Eletrônicos'],
  ['Tecnologia › Softwares', 'Tecnologia › Softwares de Compra Única'],
  ['Trabalho › Alimentação', 'Trabalho › Alimentação Profissional'],
  ['Trabalho › Cursos', 'Trabalho › Capacitação Profissional'],
  ['Trabalho › Equipamentos', 'Trabalho › Equipamentos Profissionais'],
  ['Trabalho › Softwares', 'Planos e Assinaturas › Softwares por Assinatura'],
  ['Trabalho › Tecnologia', 'Trabalho › Equipamentos Profissionais'],
  ['Trabalho › Transporte', 'Trabalho › Transporte Profissional'],
  ['Veículos e Transporte › Acessórios', 'Veículos e Transporte › Acessórios Veiculares'],
  ['Veículos e Transporte › Aplicativos', 'Veículos e Transporte › Aplicativos de Transporte'],
  ['Veículos e Transporte › IPVA', 'Taxas e Impostos › IPVA'],
  ['Veículos e Transporte › Manutenção', 'Veículos e Transporte › Manutenção Veicular'],
  ['Veículos e Transporte › Multas', 'Veículos e Transporte › Multas de Trânsito'],
  ['Veículos e Transporte › Seguro', 'Segurança e Seguros › Seguro Veicular'],
  ['Vestuário › Acessórios', 'Vestuário › Acessórios de Moda'],
  ['Viagens › Alimentação', 'Viagens › Alimentação em Viagem'],
  ['Viagens › Combustível', 'Viagens › Combustível em Viagem'],
  ['Viagens › Compras', 'Viagens › Compras em Viagem'],
  ['Viagens › Passeios', 'Viagens › Passeios Turísticos'],
  ['Viagens › Pedágio', 'Viagens › Pedágios em Viagem'],
  ['Viagens › Seguro', 'Viagens › Seguro Viagem'],
  ['Viagens › Transporte', 'Viagens › Transporte em Viagem'],
];
const INCOME_MOVES: Move[] = [
  [
    'Empréstimos a Terceiros › Cartão de Crédito Emprestado',
    'Empréstimos a Terceiros › Devolução de Cartão Emprestado',
  ],
  [
    'Empréstimos a Terceiros › Compras para Terceiros',
    'Empréstimos a Terceiros › Devolução de Compras para Terceiros',
  ],
  [
    'Empréstimos a Terceiros › Contas Pagas para Terceiros',
    'Empréstimos a Terceiros › Devolução de Contas Pagas',
  ],
  [
    'Empréstimos a Terceiros › Despesas Compartilhadas',
    'Empréstimos a Terceiros › Devolução de Despesas Compartilhadas',
  ],
  [
    'Empréstimos a Terceiros › Dinheiro Emprestado',
    'Empréstimos a Terceiros › Devolução de Dinheiro Emprestado',
  ],
];

const SEPARATOR = ' › ';
const MOVE_ROWS = [
  ...EXPENSE_MOVES.map((move) => ['expense', ...move] as const),
  ...INCOME_MOVES.map((move) => ['income', ...move] as const),
]
  .map(([type, from, to], index) => {
    const [root, child] = to.split(SEPARATOR);
    return `(${index}, '${type}', '${from}', '${root}', ${child ? `'${child}'` : 'NULL'})`;
  })
  .join(',\n');

/**
 * Lista final de categorias (Q-43), que substitui a anterior. Nas contas existentes, tudo o que
 * está numa categoria que sai passa para a equivalente; limites no mesmo mês são somados.
 * Categorias do usuário que não estão no mapa não mudam.
 */
export class FinalCategories1799366400000 implements MigrationInterface {
  name = 'FinalCategories1799366400000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(defaultCategories(DEFAULTS_Q43));
    await queryRunner.query(CREATE_MERGE_CATEGORY);

    // Muda nome ou principal no mesmo registro, com a aparência da lista nova e o histórico.
    await queryRunner.query(`
      CREATE FUNCTION pg_temp.place_category(category_id uuid, new_parent uuid, new_name text) RETURNS void
      LANGUAGE plpgsql AS $$
      DECLARE
        old categories%ROWTYPE;
        look record;
        root_name text;
      BEGIN
        SELECT * INTO old FROM categories WHERE id = category_id;
        SELECT name INTO root_name FROM categories WHERE id = new_parent;
        SELECT d.color, d.icon INTO look FROM default_categories() d
         WHERE d.type = old.type AND d.name = new_name
           AND lower(d.parent_name) IS NOT DISTINCT FROM lower(root_name);
        UPDATE categories
           SET parent_id = new_parent, name = new_name,
               color = COALESCE(look.color, color), icon = COALESCE(look.icon, icon),
               updated_at = now(), version = version + 1
         WHERE id = category_id;
        INSERT INTO audit_events (workspace_id, entity_type, entity_id, action, changes)
        VALUES (old.workspace_id, 'category', old.id, 'updated',
          CASE WHEN old.name <> new_name
               THEN jsonb_build_object('name', jsonb_build_object('from', old.name, 'to', new_name))
               ELSE '{}'::jsonb END
          || CASE WHEN old.parent_id IS DISTINCT FROM new_parent
               THEN jsonb_build_object('parentId', jsonb_build_object('from', old.parent_id, 'to', new_parent))
               ELSE '{}'::jsonb END);
      END
      $$
    `);

    // Situação anterior, por caminho, antes de qualquer mudança de nome.
    await queryRunner.query(`
      CREATE TEMPORARY TABLE category_moves ON COMMIT DROP AS
      SELECT m.ord, c.id, c.workspace_id, c.type, c.parent_id IS NULL AS is_root, m.to_root, m.to_child
        FROM (VALUES
          ${MOVE_ROWS}
        ) AS m (ord, type, path, to_root, to_child)
        JOIN categories c ON c.type = m.type AND NOT c.is_system
        LEFT JOIN categories p ON p.id = c.parent_id
       WHERE lower(concat_ws('${SEPARATOR}', p.name, c.name)) = lower(m.path)
    `);
    await queryRunner.query(`
      DO $$
      DECLARE
        item record;
        child record;
        destination uuid;
        twin uuid;
      BEGIN
        -- 1. Principais: a primeira que vira a nova só muda de nome.
        FOR item IN SELECT * FROM category_moves WHERE is_root AND to_child IS NULL ORDER BY ord LOOP
          IF NOT EXISTS (SELECT 1 FROM categories
                          WHERE workspace_id = item.workspace_id AND type = item.type
                            AND parent_id IS NULL AND lower(name) = lower(item.to_root)) THEN
            PERFORM pg_temp.place_category(item.id, NULL, item.to_root);
            DELETE FROM category_moves WHERE id = item.id;
          END IF;
        END LOOP;
        -- Principais da lista que ainda faltam: são destino das subcategorias abaixo.
        INSERT INTO categories (workspace_id, type, name, color, icon)
          SELECT w.id, d.type, d.name, d.color, d.icon
            FROM workspaces w CROSS JOIN default_categories() d
           WHERE d.parent_name IS NULL AND NOT d.is_system
          ON CONFLICT DO NOTHING;

        -- 2. Subcategorias do mapa.
        FOR item IN SELECT * FROM category_moves WHERE NOT is_root ORDER BY ord LOOP
          SELECT id INTO STRICT destination FROM categories
           WHERE workspace_id = item.workspace_id AND type = item.type
             AND parent_id IS NULL AND lower(name) = lower(item.to_root);
          IF item.to_child IS NULL THEN
            PERFORM pg_temp.merge_category(item.id, destination);
          ELSE
            SELECT id INTO twin FROM categories
             WHERE parent_id = destination AND lower(name) = lower(item.to_child);
            IF twin IS NULL THEN
              PERFORM pg_temp.place_category(item.id, destination, item.to_child);
            ELSIF twin <> item.id THEN
              PERFORM pg_temp.merge_category(item.id, twin);
            END IF;
          END IF;
        END LOOP;

        -- 3. Principais que saem: as subcategorias restantes acompanham; depois, o que era direto.
        FOR item IN SELECT * FROM category_moves WHERE is_root ORDER BY ord LOOP
          SELECT id INTO STRICT destination FROM categories
           WHERE workspace_id = item.workspace_id AND type = item.type
             AND parent_id IS NULL AND lower(name) = lower(item.to_root);
          FOR child IN SELECT * FROM categories WHERE parent_id = item.id LOOP
            SELECT id INTO twin FROM categories
             WHERE parent_id = destination AND lower(name) = lower(child.name);
            IF twin IS NULL THEN
              PERFORM pg_temp.place_category(child.id, destination, child.name);
            ELSE
              PERFORM pg_temp.merge_category(child.id, twin);
            END IF;
          END LOOP;
          IF item.to_child IS NOT NULL THEN
            SELECT id INTO twin FROM categories
             WHERE parent_id = destination AND lower(name) = lower(item.to_child);
            IF twin IS NULL THEN
              PERFORM pg_temp.place_category(item.id, destination, item.to_child);
              CONTINUE;
            END IF;
            destination := twin;
          END IF;
          PERFORM pg_temp.merge_category(item.id, destination);
        END LOOP;
      END
      $$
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
    await queryRunner.query('DROP TABLE category_moves');
    await queryRunner.query('DROP FUNCTION pg_temp.place_category(uuid, uuid, text)');
    await queryRunner.query('DROP FUNCTION pg_temp.merge_category(uuid, uuid)');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    // A conversão fica: não dá para saber de qual categoria veio cada lançamento.
    await queryRunner.query(defaultCategories(DEFAULTS_Q42));
  }
}
