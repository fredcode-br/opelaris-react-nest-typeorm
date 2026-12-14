import { Construction } from 'lucide-react';
import { EmptyState } from '@/components/feedback/empty-state';
import { PageHeader } from '@/components/layout/page-header';
import { useDocumentTitle } from '@/hooks/use-document-title';

interface UnderConstructionPageProps {
  title: string;
  description: string;
  /** Etapa do roadmap em que a área será entregue. */
  stage: number;
}

/** Página honesta para áreas ainda não implementadas (sem dados fictícios nem botões falsos). */
export function UnderConstructionPage({ title, description, stage }: UnderConstructionPageProps) {
  useDocumentTitle(title);
  return (
    <div className="space-y-6">
      <PageHeader title={title} description={description} />
      <EmptyState
        icon={Construction}
        title="Em construção"
        description={`Esta área será entregue na Etapa ${stage} do desenvolvimento.`}
      />
    </div>
  );
}
