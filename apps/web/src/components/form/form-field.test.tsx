import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FormField } from './form-field';

describe('FormField', () => {
  it('liga rótulo, ajuda e erro ao campo para leitores de tela', () => {
    render(
      <FormField
        label="Descrição"
        description="Como aparece no extrato."
        error="Informe a descrição."
        required
      >
        {(control) => <input {...control} />}
      </FormField>,
    );
    const input = screen.getByRole('textbox', { name: /Descrição/ });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-required', 'true');
    expect(input).toHaveAccessibleDescription('Como aparece no extrato. Informe a descrição.');
    expect(screen.getByRole('alert')).toHaveTextContent('Informe a descrição.');
  });

  it('não marca o campo como inválido sem erro', () => {
    render(<FormField label="Observação">{(control) => <input {...control} />}</FormField>);
    const input = screen.getByRole('textbox', { name: 'Observação' });
    expect(input).toHaveAttribute('aria-invalid', 'false');
    expect(input).not.toHaveAttribute('aria-describedby');
  });
});
