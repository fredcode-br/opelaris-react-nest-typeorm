import { Compass } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/features/finance/components/confirm-dialog';
import { formatDateTime } from '@/features/finance/lib/finance-format';
import { useAuth } from '@/providers/use-auth';
import { useEndDemo } from '../api/demo-api';

/** Faixa fixa enquanto a sessão for de demonstração: avisa e permite sair. */
export function DemoBanner() {
  const { user } = useAuth();
  const end = useEndDemo();
  const [confirming, setConfirming] = useState(false);
  if (!user?.isDemo) return null;

  return (
    <div
      role="region"
      aria-label="Demonstração"
      className="border-b bg-accent text-accent-foreground"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 text-sm md:px-6">
        <Compass aria-hidden className="size-4 shrink-0" />
        <p className="min-w-48 flex-1">
          <strong>Demonstração</strong> com dados fictícios: altere à vontade. Tudo é apagado ao
          sair{user.demoExpiresAt && ` ou em ${formatDateTime(user.demoExpiresAt)}`}.
        </p>
        <Button
          size="sm"
          variant="outline"
          className="bg-transparent"
          onClick={() => setConfirming(true)}
        >
          Sair da demonstração
        </Button>
      </div>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Sair da demonstração?"
        description="Todos os dados fictícios desta demonstração serão apagados agora. Para usar o Opelaris com seus dados, crie uma conta gratuita."
        confirmLabel="Sair e apagar"
        destructive
        pending={end.isPending}
        onConfirm={() =>
          end.mutate(undefined, {
            onError: () =>
              toast.error('Não foi possível encerrar a demonstração. Tente novamente.'),
          })
        }
      />
    </div>
  );
}
