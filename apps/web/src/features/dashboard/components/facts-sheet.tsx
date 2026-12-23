import type { DashboardFactsQueryInput } from '@opelaris/shared';
import { ReceiptText } from 'lucide-react';
import { SideSheet } from '@/features/finance/components/side-sheet';
import { FactList } from '@/features/planning/components/fact-list';
import { useDashboardFacts } from '../api/dashboard-api';

export interface FactsDrill {
  title: string;
  description: string;
  query: DashboardFactsQueryInput;
}

/** Detalhamento de um indicador do dashboard: os lançamentos que formam o valor (RF060). */
export function FactsSheet({ drill, onClose }: { drill: FactsDrill | null; onClose: () => void }) {
  const facts = useDashboardFacts(drill?.query ?? null);
  if (!drill) return null;
  return (
    <SideSheet title={drill.title} description={drill.description} onClose={onClose}>
      <FactList
        query={facts}
        label={drill.title}
        categoryId={drill.query.categoryId}
        onOpen={onClose}
        empty={{
          icon: ReceiptText,
          title: 'Nenhum lançamento',
          description: 'Nada compõe este valor no período e com os filtros escolhidos.',
        }}
      />
    </SideSheet>
  );
}
