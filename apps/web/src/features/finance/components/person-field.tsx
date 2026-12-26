import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { FormField } from '@/components/form/form-field';
import { usePeople } from '../api/finance-api';
import { PersonSelect } from './finance-selects';

/** "Responsável" nos formulários de lançamento, compra e recorrência (Q-31). */
export function PersonField({
  value,
  onChange,
  error,
  onLeave,
  card = false,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  error?: string;
  /** Fecha o formulário ao ir para o cadastro de pessoas. */
  onLeave: () => void;
  /** Compra no cartão: entra na receita a receber da pessoa (Q-32). */
  card?: boolean;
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
  ) : card ? (
    'Se a compra é de outra pessoa, o valor entra numa receita a receber dela, somada por fatura, na data de fechamento.'
  ) : (
    'Se outra pessoa deve pagar isto a você. Ela pode receber um lembrete antes do vencimento.'
  );
  return (
    <FormField
      label="Responsável"
      error={error}
      description={description}
      className="sm:col-span-2"
    >
      {(control) => <PersonSelect {...control} value={value} onChange={onChange} />}
    </FormField>
  );
}
