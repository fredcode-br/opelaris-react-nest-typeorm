import type { Category } from '@opelaris/shared';
import { useState } from 'react';
import { toast } from 'sonner';
import { Label } from '@/components/ui/label';
import { ApiError } from '@/lib/http';
import { useDeleteCategory } from '../api/finance-api';
import { ConfirmDialog } from './confirm-dialog';
import { CategorySelect } from './finance-selects';

/** RF024: com lançamentos, escolher para onde levá-los antes de excluir. */
export function CategoryDeleteDialog({
  category,
  onClose,
}: {
  category: Category;
  onClose: () => void;
}) {
  const remove = useDeleteCategory();
  const [target, setTarget] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const needsTarget = category.transactionCount > 0;

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Excluir “${category.name}”?`}
      destructive
      confirmLabel={needsTarget ? 'Reclassificar e excluir' : 'Excluir'}
      pending={remove.isPending}
      description={
        <span className="grid gap-3">
          <span>
            {needsTarget
              ? `Ela tem ${category.transactionCount} lançamento(s). Escolha a categoria que vai recebê-los. Se preferir manter o histórico como está, arquive em vez de excluir.`
              : 'A categoria não tem lançamentos e será excluída.'}
          </span>
          {needsTarget && (
            <span className="grid gap-2 text-foreground">
              <Label htmlFor="reassign-target">Levar lançamentos para</Label>
              <CategorySelect
                id="reassign-target"
                type={category.type}
                value={target}
                onChange={setTarget}
                aria-invalid={Boolean(error)}
              />
            </span>
          )}
          {error && (
            <span role="alert" className="text-sm font-medium text-destructive">
              {error}
            </span>
          )}
        </span>
      }
      onConfirm={() => {
        setError(null);
        if (needsTarget && (!target || target === category.id)) {
          setError('Escolha outra categoria para receber os lançamentos.');
          return;
        }
        remove.mutate(
          { categoryId: category.id, reassignToId: needsTarget ? target : null },
          {
            onSuccess: () => {
              toast.success('Categoria excluída.');
              onClose();
            },
            onError: (cause) =>
              setError(cause instanceof ApiError ? cause.message : 'Não foi possível excluir.'),
          },
        );
      }}
    />
  );
}
