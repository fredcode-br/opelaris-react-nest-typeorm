import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { FormField } from '@/components/form/form-field';
import { usePeople } from '../api/finance-api';
import { PersonSelect } from './finance-selects';

/** "Quem vai pagar" nos formulários de lançamento, compra e recorrência (Q-31). */
export function PersonField({
  value,
  onChange,
  error,
  onLeave,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  error?: string;
  /** Fecha o formulário ao ir para o cadastro de pessoas. */
  onLeave: () => void;
}) {
  const people = usePeople();
  const empty = people.data?.items.length === 0;
  const description: ReactNode = empty ? (
    <>
      Para cobrar alguém, primeiro{' '}
      <Link to="/pessoas" onClick={onLeave} className="font-medium text-primary underline">
        cadastre a pessoa
      </Link>
      .
    </>
  ) : (
    'Se outra pessoa deve pagar isto a você. Ela pode receber um lembrete antes do vencimento.'
  );
  return (
    <FormField
      label="Quem vai pagar"
      error={error}
      description={description}
      className="sm:col-span-2"
    >
      {(control) => <PersonSelect {...control} value={value} onChange={onChange} />}
    </FormField>
  );
}
