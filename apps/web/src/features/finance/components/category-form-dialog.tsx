import { zodResolver } from '@hookform/resolvers/zod';
import {
  type Category,
  type CategoryCreateData,
  type CategoryCreateInput,
  categoryCreateSchema,
  type CategoryType,
} from '@opelaris/shared';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { FormAlert } from '@/features/auth/components/auth-card';
import { applyApiErrors } from '@/lib/form-errors';
import { useCategories, useCreateCategory, useUpdateCategory } from '../api/finance-api';
import { AppearancePicker } from './appearance-picker';

const FIELDS = ['name', 'type', 'parentId', 'color', 'icon', 'description'] as const;
const NO_PARENT = 'none';

interface CategoryFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category?: Category;
  /** Valores iniciais de uma nova categoria (tipo da aba ou categoria superior). */
  defaults?: { type: CategoryType; parentId?: string | null; name?: string };
  /** Aberto de um lançamento: o tipo é o dele, e a categoria criada volta por aqui. */
  onCreated?: (category: Category) => void;
}

/** Personalização de categorias (RF022): nome, tipo, superior, cor, ícone e descrição. */
export function CategoryFormDialog({
  open,
  onOpenChange,
  category,
  defaults,
  onCreated,
}: CategoryFormDialogProps) {
  const categories = useCategories();
  const create = useCreateCategory();
  const update = useUpdateCategory();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<CategoryCreateInput, unknown, CategoryCreateData>({
    resolver: zodResolver(categoryCreateSchema),
    values: category
      ? {
          name: category.name,
          type: category.type,
          parentId: category.parentId,
          color: category.color,
          icon: category.icon,
          description: category.description ?? '',
        }
      : {
          name: defaults?.name ?? '',
          type: defaults?.type ?? 'expense',
          parentId: defaults?.parentId ?? null,
          color: 'emerald',
          icon: 'circle-ellipsis',
          description: '',
        },
  });
  const { errors, isSubmitting } = form.formState;
  const type = useWatch({ control: form.control, name: 'type' });
  const isSystem = category?.isSystem ?? false;
  const hasChildren = (category?.children.length ?? 0) > 0;
  const typeLocked = isSystem || hasChildren || (category?.transactionCount ?? 0) > 0;
  const parents = (categories.data ?? []).filter(
    (item) =>
      item.type === type &&
      item.id !== category?.id &&
      (!item.archived || item.id === category?.parentId),
  );

  const close = (next: boolean) => {
    if (!next) {
      form.reset();
      setFormError(null);
    }
    onOpenChange(next);
  };

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      if (category) {
        await update.mutateAsync({ ...values, categoryId: category.id, version: category.version });
        toast.success('Categoria atualizada.');
      } else {
        const created = await create.mutateAsync(values);
        toast.success(created.parentId ? 'Subcategoria criada.' : 'Categoria criada.');
        onCreated?.(created);
      }
      close(false);
    } catch (error) {
      setFormError(applyApiErrors(error, form.setError, FIELDS));
    }
  });

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {category
              ? 'Editar categoria'
              : onCreated
                ? `Nova categoria de ${type === 'income' ? 'receita' : 'despesa'}`
                : 'Nova categoria'}
          </DialogTitle>
          <DialogDescription>
            {isSystem
              ? '“Outros” fica sempre disponível: só a cor, o ícone e a descrição podem mudar.'
              : onCreated
                ? 'Ao criar, ela já fica escolhida no lançamento.'
                : 'Use subcategorias para detalhar (ex.: Alimentação › Supermercado).'}
          </DialogDescription>
        </DialogHeader>
        <form
          id="category-form"
          onSubmit={(event) => {
            // No React, o envio sobe até o formulário do lançamento que abriu este modal.
            event.stopPropagation();
            void onSubmit(event);
          }}
          noValidate
          className="grid items-start gap-4 sm:grid-cols-2"
        >
          <div className="sm:col-span-2">
            <FormAlert message={formError} />
          </div>
          <FormField label="Nome" error={errors.name?.message} required className="sm:col-span-2">
            {(control) => (
              <Input {...control} maxLength={60} readOnly={isSystem} {...form.register('name')} />
            )}
          </FormField>
          {!onCreated && (
            <FormField
              label="Tipo"
              error={errors.type?.message}
              required
              description={
                typeLocked && !isSystem
                  ? 'Bloqueado: a categoria já tem lançamentos ou subcategorias.'
                  : undefined
              }
            >
              {(control) => (
                <Controller
                  control={form.control}
                  name="type"
                  render={({ field }) => (
                    <ToggleGroup
                      type="single"
                      variant="outline"
                      value={field.value}
                      disabled={typeLocked}
                      aria-labelledby={control.id}
                      onValueChange={(value) => {
                        if (!value) return;
                        field.onChange(value);
                        form.setValue('parentId', null);
                      }}
                    >
                      <ToggleGroupItem value="expense">Despesa</ToggleGroupItem>
                      <ToggleGroupItem value="income">Receita</ToggleGroupItem>
                    </ToggleGroup>
                  )}
                />
              )}
            </FormField>
          )}
          <FormField
            label="Categoria superior"
            error={errors.parentId?.message}
            description={
              hasChildren
                ? 'Categorias com subcategorias ficam no primeiro nível.'
                : onCreated
                  ? 'Para criar uma subcategoria, escolha em qual categoria ela fica.'
                  : undefined
            }
            className={onCreated ? 'sm:col-span-2' : undefined}
          >
            {(control) => (
              <Controller
                control={form.control}
                name="parentId"
                render={({ field }) => (
                  <Select
                    value={field.value ?? NO_PARENT}
                    disabled={isSystem || hasChildren}
                    onValueChange={(value) => {
                      field.onChange(value === NO_PARENT ? null : value);
                      // No lançamento, a subcategoria já vem com a cor da principal, como na lista padrão.
                      const parent = parents.find((item) => item.id === value);
                      if (onCreated && parent) form.setValue('color', parent.color);
                    }}
                  >
                    <SelectTrigger {...control} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_PARENT}>Nenhuma (principal)</SelectItem>
                      {parents.map((parent) => (
                        <SelectItem key={parent.id} value={parent.id}>
                          {parent.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            )}
          </FormField>
          <div className="sm:col-span-2">
            <Controller
              control={form.control}
              name="color"
              render={({ field: color }) => (
                <Controller
                  control={form.control}
                  name="icon"
                  render={({ field: icon }) => (
                    <AppearancePicker
                      color={color.value}
                      icon={icon.value}
                      onColorChange={color.onChange}
                      onIconChange={icon.onChange}
                    />
                  )}
                />
              )}
            />
          </div>
          {!onCreated && (
            <FormField
              label="Descrição"
              error={errors.description?.message}
              className="sm:col-span-2"
            >
              {(control) => (
                <Textarea {...control} rows={2} maxLength={255} {...form.register('description')} />
              )}
            </FormField>
          )}
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => close(false)}>
            Cancelar
          </Button>
          <Button type="submit" form="category-form" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : category ? 'Salvar' : 'Criar categoria'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
