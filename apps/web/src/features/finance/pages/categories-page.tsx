import type { Category, CategoryType } from '@opelaris/shared';
import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  EllipsisVertical,
  Pencil,
  Plus,
  Tags,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { CategoryIcon } from '@/components/data/category-icon';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { usePersistentState } from '@/hooks/use-persistent-state';
import { cn } from '@/lib/cn';
import { ApiError } from '@/lib/http';
import { useArchiveCategory, useCategories } from '../api/finance-api';
import { CategoryDeleteDialog } from '../components/category-delete-dialog';
import { CategoryFormDialog } from '../components/category-form-dialog';

type Dialog =
  | { kind: 'create'; type: CategoryType; parentId: string | null }
  | { kind: 'edit' | 'delete'; category: Category }
  | null;

/** Categorias de receita e despesa (LR003), com subcategorias e arquivamento. */
export default function CategoriesPage() {
  useDocumentTitle('Categorias');
  const categories = useCategories();
  const archive = useArchiveCategory();
  const [tab, setTab] = useState<CategoryType>('expense');
  const [showArchived, setShowArchived] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  // Subcategorias começam recolhidas; as abertas ficam lembradas neste navegador.
  const [openIds, setOpenIds] = usePersistentState<string[]>('opelaris:categorias-abertas', []);

  const visibleChildren = (root: Category) =>
    root.children.filter((child) => showArchived || !child.archived);

  const toggleOpen = (rootId: string) =>
    setOpenIds(
      openIds.includes(rootId) ? openIds.filter((id) => id !== rootId) : [...openIds, rootId],
    );

  const toggleArchive = (category: Category) =>
    archive.mutate(
      { categoryId: category.id, archived: !category.archived },
      {
        onSuccess: () =>
          toast.success(category.archived ? 'Categoria reativada.' : 'Categoria arquivada.'),
        onError: (error) =>
          toast.error(error instanceof ApiError ? error.message : 'Não foi possível concluir.'),
      },
    );

  const renderToggle = (root: Category) => {
    const count = visibleChildren(root).length;
    if (count === 0) return null;
    const open = openIds.includes(root.id);
    return (
      <Button
        variant="ghost"
        size="sm"
        className="text-muted-foreground"
        aria-expanded={open}
        aria-controls={open ? `subcategorias-${root.id}` : undefined}
        aria-label={`${count} ${count === 1 ? 'subcategoria' : 'subcategorias'} de ${root.name}`}
        onClick={() => toggleOpen(root.id)}
      >
        {`${count} `}
        <span className="hidden sm:inline">{count === 1 ? 'subcategoria' : 'subcategorias'}</span>
        <ChevronDown aria-hidden className={cn('transition-transform', open && 'rotate-180')} />
      </Button>
    );
  };

  const renderRow = (category: Category, child = false) => (
    <div
      className={cn(
        'flex items-center gap-3 px-4 py-3',
        child && 'pl-12',
        category.archived && 'opacity-70',
      )}
    >
      <CategoryIcon icon={category.icon} color={category.color} size={child ? 'sm' : 'md'} />
      <div className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="truncate font-medium">{category.name}</span>
          {category.archived && <Badge variant="secondary">Arquivada</Badge>}
          {category.isSystem && <Badge variant="outline">Sempre disponível</Badge>}
        </span>
        {category.transactionCount > 0 && (
          <span className="text-xs text-muted-foreground">
            {category.transactionCount} lançamento(s)
          </span>
        )}
      </div>
      {!child && renderToggle(category)}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Ações da categoria ${category.name}`}>
            <EllipsisVertical />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setDialog({ kind: 'edit', category })}>
            <Pencil aria-hidden />
            Editar
          </DropdownMenuItem>
          {!child && !category.isSystem && !category.archived && (
            <DropdownMenuItem
              onSelect={() => {
                // Abre o grupo para a nova subcategoria aparecer ao salvar.
                if (!openIds.includes(category.id)) toggleOpen(category.id);
                setDialog({ kind: 'create', type: category.type, parentId: category.id });
              }}
            >
              <Plus aria-hidden />
              Nova subcategoria
            </DropdownMenuItem>
          )}
          {!category.isSystem && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => toggleArchive(category)}>
                {category.archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
                {category.archived ? 'Reativar' : 'Arquivar'}
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                disabled={category.children.length > 0}
                onSelect={() => setDialog({ kind: 'delete', category })}
              >
                <Trash2 aria-hidden />
                Excluir
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );

  const renderTree = (type: CategoryType) => {
    const roots = (categories.data ?? []).filter(
      (item) => item.type === type && (showArchived || !item.archived),
    );
    if (roots.length === 0) {
      return (
        <EmptyState
          icon={Tags}
          title="Nenhuma categoria"
          description="Crie categorias para classificar seus lançamentos."
        />
      );
    }
    const groups = roots.filter((root) => visibleChildren(root).length > 0).map((root) => root.id);
    const allOpen = groups.every((id) => openIds.includes(id));
    return (
      <div className="space-y-2">
        {groups.length > 0 && (
          <div className="flex justify-end">
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                setOpenIds(
                  allOpen
                    ? openIds.filter((id) => !groups.includes(id))
                    : [...new Set([...openIds, ...groups])],
                )
              }
            >
              {allOpen ? <ChevronsDownUp aria-hidden /> : <ChevronsUpDown aria-hidden />}
              {allOpen ? 'Recolher todas' : 'Expandir todas'}
            </Button>
          </div>
        )}
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {roots.map((root) => (
            <li key={root.id}>
              {renderRow(root)}
              {openIds.includes(root.id) && visibleChildren(root).length > 0 && (
                <ul id={`subcategorias-${root.id}`} className="divide-y border-t">
                  {visibleChildren(root).map((child) => (
                    <li key={child.id}>{renderRow(child, true)}</li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Categorias"
        description="Classifique receitas e despesas. Arquivadas continuam no histórico."
        actions={
          <Button onClick={() => setDialog({ kind: 'create', type: tab, parentId: null })}>
            <Plus aria-hidden />
            Nova categoria
          </Button>
        }
      />
      {categories.isError ? (
        <ErrorState
          message={
            categories.error instanceof ApiError ? categories.error.message : 'Tente novamente.'
          }
          onRetry={() => void categories.refetch()}
        />
      ) : categories.isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <Tabs value={tab} onValueChange={(value) => setTab(value as CategoryType)}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <TabsList>
              <TabsTrigger value="expense">Despesas</TabsTrigger>
              <TabsTrigger value="income">Receitas</TabsTrigger>
            </TabsList>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={showArchived} onCheckedChange={setShowArchived} />
              Mostrar arquivadas
            </label>
          </div>
          <TabsContent value="expense" className="mt-4">
            {renderTree('expense')}
          </TabsContent>
          <TabsContent value="income" className="mt-4">
            {renderTree('income')}
          </TabsContent>
        </Tabs>
      )}

      <CategoryFormDialog
        open={dialog?.kind === 'create' || dialog?.kind === 'edit'}
        onOpenChange={(open) => !open && setDialog(null)}
        category={dialog?.kind === 'edit' ? dialog.category : undefined}
        defaults={
          dialog?.kind === 'create' ? { type: dialog.type, parentId: dialog.parentId } : undefined
        }
      />
      {dialog?.kind === 'delete' && (
        <CategoryDeleteDialog category={dialog.category} onClose={() => setDialog(null)} />
      )}
    </div>
  );
}
