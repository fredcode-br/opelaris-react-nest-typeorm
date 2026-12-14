import type { Category, CategoryType } from '@opelaris/shared';

/** Ativas do tipo pedido; principais como grupos com as subcategorias dentro. */
export function categoryOptions(
  categories: Category[],
  type: CategoryType,
  keepId?: string | null,
) {
  const visible = (item: Category) => !item.archived || item.id === keepId;
  return categories
    .filter((root) => root.type === type && (visible(root) || root.children.some(visible)))
    .map((root) => ({ root, children: root.children.filter(visible), selectable: visible(root) }));
}
