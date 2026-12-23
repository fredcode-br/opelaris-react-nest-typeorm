import type { CategoryRef } from '@opelaris/shared';
import { ReceiptText } from 'lucide-react';
import { SideSheet } from '@/features/finance/components/side-sheet';
import { useCategoryEntries } from '../api/planning-api';
import { FactList } from './fact-list';

interface CategoryEntriesSheetProps {
  category: CategoryRef | null;
  month: string;
  monthLabel: string;
  onClose: () => void;
}

/** Lançamentos que compõem o valor da categoria (e subcategorias) no mês. */
export function CategoryEntriesSheet({
  category,
  month,
  monthLabel,
  onClose,
}: CategoryEntriesSheetProps) {
  const entries = useCategoryEntries(category?.id ?? null, month);
  if (!category) return null;
  return (
    <SideSheet
      title={category.parentName ? `${category.parentName} › ${category.name}` : category.name}
      description={`Lançamentos de ${monthLabel.toLowerCase()} que compõem o valor.`}
      onClose={onClose}
    >
      <FactList
        query={entries}
        label="Lançamentos da categoria"
        categoryId={category.id}
        onOpen={onClose}
        empty={{
          icon: ReceiptText,
          title: 'Nenhum lançamento neste mês',
          description: 'Os pagamentos, pendências e parcelas da categoria aparecem aqui.',
        }}
      />
    </SideSheet>
  );
}
