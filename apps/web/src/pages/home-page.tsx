import { ArrowLeftRight, Landmark } from 'lucide-react';
import { Link } from 'react-router';
import { EmptyState } from '@/components/feedback/empty-state';
import { PageHeader } from '@/components/layout/page-header';
import { Button } from '@/components/ui/button';
import { ApiStatus } from '@/features/system/components/api-status';
import { useDocumentTitle } from '@/hooks/use-document-title';

/** Início. O painel com indicadores reais chega na Etapa 8 (RF051–RF061). */
export default function HomePage() {
  useDocumentTitle('Início');
  return (
    <div className="space-y-6">
      <PageHeader title="Início" description="Seu norte financeiro." />
      <EmptyState
        icon={Landmark}
        title="Seu painel aparece aqui"
        description="Quando você cadastrar contas e lançamentos, o Opelaris mostra saldo, receitas, despesas e previsões. O cadastro chega nas próximas etapas."
        action={
          <Button asChild variant="outline">
            <Link to="/movimentacoes">
              <ArrowLeftRight aria-hidden />
              Ver movimentações
            </Link>
          </Button>
        }
      />
      <ApiStatus />
    </div>
  );
}
