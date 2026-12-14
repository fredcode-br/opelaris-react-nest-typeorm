import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { DataTable, Pagination } from './data-table';

const rows = [
  { id: 'a', name: 'Supermercado' },
  { id: 'b', name: 'Farmácia' },
];

describe('DataTable', () => {
  it('abre a linha com clique e com teclado', async () => {
    const onRowClick = vi.fn();
    render(
      <DataTable
        caption="Lançamentos"
        rows={rows}
        getRowId={(row) => row.id}
        columns={[{ id: 'name', header: 'Descrição', cell: (row) => row.name }]}
        renderMobileItem={(row) => row.name}
        onRowClick={onRowClick}
      />,
    );
    const table = screen.getByRole('table', { name: 'Lançamentos' });
    const firstRow = within(table).getAllByRole('row')[1];
    if (!firstRow) throw new Error('linha não encontrada');
    await userEvent.click(firstRow);
    expect(onRowClick).toHaveBeenLastCalledWith(rows[0]);

    firstRow.focus();
    await userEvent.keyboard('{Enter}');
    expect(onRowClick).toHaveBeenCalledTimes(2);
  });

  it('mostra o estado vazio quando não há linhas', () => {
    render(
      <DataTable
        caption="Lançamentos"
        rows={[]}
        getRowId={() => ''}
        columns={[]}
        renderMobileItem={() => null}
        empty={<p>Nenhum lançamento</p>}
      />,
    );
    expect(screen.getByText('Nenhum lançamento')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('mostra carregamento acessível', () => {
    render(
      <DataTable
        caption="Lançamentos"
        rows={[]}
        getRowId={() => ''}
        columns={[]}
        renderMobileItem={() => null}
        isLoading
      />,
    );
    expect(screen.getByLabelText('Carregando Lançamentos')).toHaveAttribute('aria-busy', 'true');
  });
});

describe('Pagination', () => {
  it('mostra o intervalo e bloqueia a navegação nas extremidades', async () => {
    const onPageChange = vi.fn();
    render(<Pagination page={1} pageSize={20} total={45} onPageChange={onPageChange} />);
    expect(screen.getByText('1–20 de 45')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Página anterior' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Próxima página' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });
});
