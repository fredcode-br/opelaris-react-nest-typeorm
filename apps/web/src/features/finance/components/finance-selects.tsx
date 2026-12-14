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
import { useAccounts, useCategories } from '../api/finance-api';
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
export function AccountSelect({
  value,
  onChange,
  placeholder = 'Escolha a conta',
  ...props
}: BaseSelectProps) {
  const accounts = useAccounts();
  const options = (accounts.data?.items ?? []).filter(
    (item) => !item.archived || item.id === value,
  );
  return (
    <Select value={value ?? ''} onValueChange={onChange} disabled={props.disabled}>
      <SelectTrigger {...props} className="w-full">
        <SelectValue placeholder={accounts.isLoading ? 'Carregando…' : placeholder} />
      </SelectTrigger>
      <SelectContent>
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
  ...props
}: BaseSelectProps & { type: CategoryType }) {
  const categories = useCategories();
  const groups = categoryOptions(categories.data ?? [], type, value);
  return (
    <Select value={value ?? ''} onValueChange={onChange} disabled={props.disabled}>
      <SelectTrigger {...props} className="w-full">
        <SelectValue placeholder={categories.isLoading ? 'Carregando…' : placeholder} />
      </SelectTrigger>
      <SelectContent>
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
