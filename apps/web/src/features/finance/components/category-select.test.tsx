import type { Category } from '@opelaris/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { CategorySelect } from './finance-selects';

const category = (id: string, name: string, children: Category[] = []): Category => ({
  id,
  name,
  type: 'expense',
  parentId: null,
  color: 'blue',
  icon: 'house',
  description: null,
  isSystem: false,
  archived: false,
  transactionCount: 0,
  version: 1,
  children,
});

vi.mock('../api/finance-api', async (original) => ({
  ...(await original<object>()),
  useCategories: () => ({
    isLoading: false,
    data: [
      category('home', 'Habitação', [category('home-fix', 'Manutenção')]),
      category('car', 'Veículos', [category('car-fix', 'Manutenção'), category('fuel', 'Multas')]),
    ],
  }),
}));

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

function setup(value: string | null = null) {
  const onChange = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CategorySelect type="expense" value={value} onChange={onChange} aria-label="Categoria" />
    </QueryClientProvider>,
  );
  return onChange;
}

it('mostra a principal junto da subcategoria escolhida', () => {
  setup('car-fix');
  expect(screen.getByRole('combobox', { name: 'Categoria' })).toHaveTextContent(
    'Veículos › Manutenção',
  );
});

it('busca sem acentos, pela subcategoria e pela principal', async () => {
  const user = userEvent.setup();
  const onChange = setup();
  await user.click(screen.getByRole('combobox', { name: 'Categoria' }));
  const search = screen.getByRole('combobox', { name: 'Buscar categoria' });
  await user.type(search, 'manutencao');
  expect(screen.getAllByRole('option')).toHaveLength(2);
  await user.type(search, ' veic');
  expect(screen.getAllByRole('option')).toHaveLength(1);
  const group = screen.getByRole('group', { name: 'Veículos' });
  await user.click(within(group).getByRole('option', { name: 'Manutenção' }));
  expect(onChange).toHaveBeenCalledWith('car-fix');
});

it('avisa quando a busca não encontra nada', async () => {
  const user = userEvent.setup();
  setup();
  await user.click(screen.getByRole('combobox', { name: 'Categoria' }));
  await user.type(screen.getByRole('combobox', { name: 'Buscar categoria' }), 'xyz');
  expect(screen.getByText('Nenhuma categoria encontrada.')).toBeVisible();
});

it('só oferece o cadastro de categoria nos lançamentos', async () => {
  const user = userEvent.setup();
  setup();
  await user.click(screen.getByRole('combobox', { name: 'Categoria' }));
  expect(screen.queryByRole('button', { name: 'Nova categoria ou subcategoria' })).toBeNull();
});
