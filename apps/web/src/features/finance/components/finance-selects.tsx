import type { CategoryType } from '@opelaris/shared';
import { CategoryIcon } from '@/components/data/category-icon';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAccounts, useCards, useCategories, usePeople } from '../api/finance-api';
import { categoryOptions } from '../lib/category-options';

interface BaseSelectProps {
  value: string | null;
  onChange: (value: string) => void;
  id?: string;
  placeholder?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
  'aria-required'?: boolean;
  'aria-label'?: string;
  disabled?: boolean;
}

/** Contas ativas (a atual continua visível mesmo se arquivada, para edições). */
const NONE = '__none__';

export function AccountSelect({
  value,
  onChange,
  placeholder = 'Escolha a conta',
  noneLabel,
  ...props
}: BaseSelectProps & {
  /** Permite escolher "nenhuma" (valor vazio), com este rótulo. */
  noneLabel?: string;
}) {
  const accounts = useAccounts();
  const options = (accounts.data?.items ?? []).filter(
    (item) => !item.archived || item.id === value,
  );
  return (
    <Select
      value={value ?? (noneLabel ? NONE : '')}
      onValueChange={(next) => onChange(next === NONE ? '' : next)}
      disabled={props.disabled}
    >
      <SelectTrigger {...props} className="w-full">
        <SelectValue placeholder={accounts.isLoading ? 'Carregando…' : placeholder} />
      </SelectTrigger>
      <SelectContent>
        {noneLabel && <SelectItem value={NONE}>{noneLabel}</SelectItem>}
        {options.map((account) => (
          <SelectItem key={account.id} value={account.id}>
            <CategoryIcon icon={account.icon} color={account.color} size="sm" />
            {account.name}
            {account.archived && ' (arquivada)'}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function CategorySelect({
  value,
  onChange,
  type,
  placeholder = 'Escolha a categoria',
  noneLabel,
  ...props
}: BaseSelectProps & { type: CategoryType; noneLabel?: string }) {
  const categories = useCategories();
  const groups = categoryOptions(categories.data ?? [], type, value);
  return (
    <Select
      value={value ?? (noneLabel ? NONE : '')}
      onValueChange={(next) => onChange(next === NONE ? '' : next)}
      disabled={props.disabled}
    >
      <SelectTrigger {...props} className="w-full">
        <SelectValue placeholder={categories.isLoading ? 'Carregando…' : placeholder} />
      </SelectTrigger>
      <SelectContent>
        {noneLabel && <SelectItem value={NONE}>{noneLabel}</SelectItem>}
        {groups.map(({ root, children, selectable }) =>
          children.length === 0 ? (
            <SelectItem key={root.id} value={root.id} disabled={!selectable}>
              <CategoryIcon icon={root.icon} color={root.color} size="sm" />
              {root.name}
            </SelectItem>
          ) : (
            <SelectGroup key={root.id}>
              <SelectLabel>{root.name}</SelectLabel>
              {selectable && (
                <SelectItem value={root.id}>
                  <CategoryIcon icon={root.icon} color={root.color} size="sm" />
                  {root.name} (geral)
                </SelectItem>
              )}
              {children.map((child) => (
                <SelectItem key={child.id} value={child.id} className="pl-6">
                  <CategoryIcon icon={child.icon} color={child.color} size="sm" />
                  {child.name}
                </SelectItem>
              ))}
            </SelectGroup>
          ),
        )}
      </SelectContent>
    </Select>
  );
}

/** Cartões ativos (o atual continua visível mesmo se arquivado, para edições). */
export function CardSelect({
  value,
  onChange,
  placeholder = 'Escolha o cartão',
  noneLabel,
  ...props
}: BaseSelectProps & { noneLabel?: string }) {
  const cards = useCards();
  const options = (cards.data?.items ?? []).filter((item) => !item.archived || item.id === value);
  return (
    <Select
      value={value ?? (noneLabel ? NONE : '')}
      onValueChange={(next) => onChange(next === NONE ? '' : next)}
      disabled={props.disabled}
    >
      <SelectTrigger {...props} className="w-full">
        <SelectValue placeholder={cards.isLoading ? 'Carregando…' : placeholder} />
      </SelectTrigger>
      <SelectContent>
        {noneLabel && <SelectItem value={NONE}>{noneLabel}</SelectItem>}
        {options.map((card) => (
          <SelectItem key={card.id} value={card.id}>
            <CategoryIcon icon={card.icon} color={card.color} size="sm" />
            {card.name}
            {card.archived && ' (arquivado)'}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Quem deve pagar (Q-31), opcional. */
export function PersonSelect({
  value,
  onChange,
  ...props
}: Omit<BaseSelectProps, 'onChange' | 'placeholder'> & {
  onChange: (value: string | null) => void;
}) {
  const people = usePeople();
  return (
    <Select
      // Sem a lista carregada, o valor atual ainda não tem nome para mostrar.
      value={people.data ? (value ?? NONE) : ''}
      onValueChange={(next) => onChange(next === NONE ? null : next)}
      disabled={props.disabled}
    >
      <SelectTrigger {...props} className="w-full">
        <SelectValue placeholder={people.isError ? 'Não foi possível carregar' : 'Carregando…'} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>Ninguém</SelectItem>
        {people.data?.items.map((person) => (
          <SelectItem key={person.id} value={person.id}>
            {person.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
