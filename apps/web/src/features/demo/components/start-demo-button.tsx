import { Compass } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/http';
import { toast } from 'sonner';
import { useStartDemo } from '../api/demo-api';

/** "Explorar demonstração": ambiente temporário com dados fictícios (RF131, L-13). */
export function StartDemoButton() {
  const start = useStartDemo();
  return (
    <div className="mt-6 space-y-2 border-t pt-6 text-center">
      <Button
        type="button"
        variant="outline"
        className="w-full"
        disabled={start.isPending}
        onClick={() =>
          start.mutate(undefined, {
            onError: (error) =>
              toast.error(
                error instanceof ApiError
                  ? error.message
                  : 'Não foi possível abrir a demonstração.',
              ),
          })
        }
      >
        <Compass aria-hidden />
        {start.isPending ? 'Preparando os dados…' : 'Explorar demonstração'}
      </Button>
      <p className="text-xs text-muted-foreground">
        Sem cadastro: dados fictícios, apagados ao sair ou em 24 horas.
      </p>
    </div>
  );
}
