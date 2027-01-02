import type { Category, CategoryType } from '@opelaris/shared';
import { Check, ChevronDown, Plus } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { CategoryIcon } from '@/components/data/category-icon';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  selectTriggerClass,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/cn';
import { useAccounts, useCards, useCategories, usePeople } from '../api/finance-api';
import { categoryOptions } from '../lib/category-options';
import { CategoryFormDialog } from './category-form-dialog';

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
      <SelectTrigger {...props} className="w-full min-w-0">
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

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** Cada palavra digitada precisa aparecer no nome da categoria ou no da principal. */
const matches = (_value: string, search: string, keywords: string[] = []) => {
  const text = normalize(keywords.join(' '));
  return normalize(search)
    .split(/\s+/)
    .every((word) => text.includes(word))
    ? 1
    : 0;
};

/** Categorias com busca, sem diferenciar acentos: a lista padrão passa de cem opções (Q-40). */
export function CategorySelect({
  value,
  onChange,
  type,
  placeholder = 'Escolha a categoria',
  noneLabel,
  creatable = false,
  disabled,
  ...props
}: BaseSelectProps & {
  type: CategoryType;
  noneLabel?: string;
  /** Nos lançamentos: cadastra a categoria que falta sem sair do formulário (Q-44). */
  creatable?: boolean;
}) {
  const categories = useCategories();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const groups = categoryOptions(categories.data ?? [], type, value);
  const selected = groups
    .flatMap(({ root, children }) => [
      { item: root, parent: null },
      ...children.map((item) => ({ item, parent: root.name })),
    ])
    .find(({ item }) => item.id === value);

  const change = (next: boolean) => {
    setOpen(next);
    if (next) setSearch('');
  };
  const choose = (next: string) => {
    onChange(next);
    setOpen(false);
  };
  const option = (item: Category, label: string, keywords: string[], className?: string) => (
    <CommandItem
      key={item.id}
      value={item.id}
      keywords={keywords}
      onSelect={() => choose(item.id)}
      className={cn('pointer-coarse:py-2.5', className)}
    >
      <CategoryIcon icon={item.icon} color={item.color} size="sm" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {item.id === value && <Check aria-hidden />}
    </CommandItem>
  );

  return (
    <>
      {/* `modal`: dentro de um painel, só assim a lista rola com a roda do mouse e o toque. */}
      <Popover modal open={open} onOpenChange={change}>
        <PopoverTrigger asChild>
          <button
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-haspopup="listbox"
            aria-controls={open ? listId : undefined}
            disabled={disabled}
            data-size="default"
            data-placeholder={selected || noneLabel ? undefined : ''}
            // Nome longo é cortado em vez de alargar a coluna do formulário.
            className={cn(selectTriggerClass, 'min-w-0')}
            {...props}
          >
            <span className="flex min-w-0 items-center gap-2">
              {selected ? (
                <>
                  <CategoryIcon icon={selected.item.icon} color={selected.item.color} size="sm" />
                  {/* Sem espaço, corta primeiro a principal: a subcategoria é a parte que importa. */}
                  <span className="flex min-w-0">
                    {selected.parent && <span className="truncate">{selected.parent}</span>}
                    <span
                      className={cn(
                        'truncate',
                        selected.parent && 'max-w-[75%] shrink-0 whitespace-pre',
                      )}
                    >
                      {selected.parent ? ` › ${selected.item.name}` : selected.item.name}
                    </span>
                  </span>
                </>
              ) : (
                <span className="truncate">
                  {categories.isLoading ? 'Carregando…' : (noneLabel ?? placeholder)}
                </span>
              )}
            </span>
            <ChevronDown aria-hidden className="size-4 opacity-50" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          aria-label="Categorias"
          className="flex max-h-[min(24rem,var(--radix-popover-content-available-height))] w-(--radix-popover-trigger-width) min-w-72 flex-col p-0"
        >
          <Command
            label="Buscar categoria"
            filter={matches}
            defaultValue={value ?? undefined}
            className="h-auto min-h-0 flex-1"
          >
            <CommandInput
              placeholder="Buscar categoria"
              value={search}
              onValueChange={(next) => {
                setSearch(next);
                // O resultado começa no topo, mesmo que a lista estivesse rolada.
                listRef.current?.scrollTo?.({ top: 0 });
              }}
              className="pointer-coarse:text-base"
            />
            <CommandList id={listId} ref={listRef} label="Categorias" className="max-h-none flex-1">
              <CommandEmpty>Nenhuma categoria encontrada.</CommandEmpty>
              {noneLabel && (
                <CommandGroup>
                  <CommandItem
                    value={NONE}
                    keywords={[noneLabel]}
                    onSelect={() => choose('')}
                    className="pointer-coarse:py-2.5"
                  >
                    <span className="flex-1">{noneLabel}</span>
                    {!value && <Check aria-hidden />}
                  </CommandItem>
                </CommandGroup>
              )}
              {groups.map(({ root, children, selectable }) =>
                children.length === 0 ? (
                  <CommandGroup key={root.id}>{option(root, root.name, [root.name])}</CommandGroup>
                ) : (
                  <CommandGroup key={root.id} heading={root.name}>
                    {selectable && option(root, `${root.name} (geral)`, [root.name, 'geral'])}
                    {children.map((child) =>
                      option(child, child.name, [root.name, child.name], 'pl-6'),
                    )}
                  </CommandGroup>
                ),
              )}
            </CommandList>
          </Command>
          {creatable && (
            <div className="border-t p-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full justify-start pointer-coarse:h-11"
                onClick={() => {
                  setOpen(false);
                  setCreating(true);
                }}
              >
                <Plus aria-hidden />
                Nova categoria ou subcategoria
              </Button>
            </div>
          )}
        </PopoverContent>
      </Popover>
      {creatable && (
        <CategoryFormDialog
          open={creating}
          onOpenChange={setCreating}
          defaults={{ type, name: search.trim() }}
          onCreated={(created) => onChange(created.id)}
        />
      )}
    </>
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
      <SelectTrigger {...props} className="w-full min-w-0">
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
      <SelectTrigger {...props} className="w-full min-w-0">
        <SelectValue placeholder={people.isError ? 'Não foi possível carregar' : 'Carregando…'} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>Eu</SelectItem>
        {people.data?.items.map((person) => (
          <SelectItem key={person.id} value={person.id}>
            {person.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
