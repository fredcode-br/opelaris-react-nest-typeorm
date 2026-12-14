import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '@/test/render';
import { AppLayout, SIDEBAR_STORAGE_KEY } from './app-layout';

describe('AppLayout', () => {
  it('oferece link para pular ao conteúdo e marca a página atual na navegação', () => {
    renderWithProviders(<AppLayout />, { route: '/contas' });
    expect(screen.getByRole('link', { name: 'Pular para o conteúdo' })).toHaveAttribute(
      'href',
      '#conteudo',
    );
    expect(screen.getByRole('main')).toHaveAttribute('id', 'conteudo');

    const sidebar = screen.getByRole('complementary');
    expect(within(sidebar).getByRole('link', { name: 'Contas' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(within(sidebar).getByRole('link', { name: 'Início' })).not.toHaveAttribute(
      'aria-current',
    );
  });

  it('recolhe o menu lateral e lembra a escolha', async () => {
    const { unmount } = renderWithProviders(<AppLayout />);
    await userEvent.click(screen.getByRole('button', { name: 'Recolher menu lateral' }));
    expect(screen.getByRole('button', { name: 'Expandir menu lateral' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe('true');
    unmount();

    renderWithProviders(<AppLayout />);
    expect(screen.getByRole('button', { name: 'Expandir menu lateral' })).toBeInTheDocument();
  });

  it('abre o lançamento rápido: receita, despesa e transferência ativas; cartão em breve', async () => {
    renderWithProviders(<AppLayout />);
    const [headerButton] = screen.getAllByRole('button', { name: 'Novo lançamento' });
    if (!headerButton) throw new Error('botão não encontrado');
    await userEvent.click(headerButton);

    const dialog = await screen.findByRole('dialog', { name: 'Novo lançamento' });
    for (const option of ['Despesa', 'Receita', 'Transferência']) {
      expect(within(dialog).getByRole('button', { name: new RegExp(option) })).toBeEnabled();
    }
    expect(within(dialog).getByRole('button', { name: /Compra no cartão/ })).toBeDisabled();
    expect(within(dialog).getAllByText('Em breve')).toHaveLength(1);
  });

  it('no celular, o menu "Mais" leva às demais áreas', async () => {
    renderWithProviders(<AppLayout />);
    await userEvent.click(screen.getByRole('button', { name: 'Mais' }));
    const dialog = await screen.findByRole('dialog', { name: 'Mais opções' });
    for (const area of [
      'Contas',
      'Categorias',
      'Cartões',
      'Gastos por categoria',
      'Configurações',
    ]) {
      expect(within(dialog).getByRole('link', { name: area })).toBeInTheDocument();
    }
  });
});
