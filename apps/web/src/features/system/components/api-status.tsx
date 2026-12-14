import { CircleAlert, CircleCheck, LoaderCircle, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useApiHealth } from '../api/use-api-health';

/** Mostra, com dados reais, se a API e o banco de dados estão acessíveis. */
export function ApiStatus() {
  const { data, error, isPending, isFetching, refetch } = useApiHealth();

  return (
    <section aria-labelledby="api-status-title" className="rounded-xl border bg-card p-5 shadow-xs">
      <h2 id="api-status-title" className="text-sm font-medium text-muted-foreground">
        Status do sistema
      </h2>

      <div role="status" aria-live="polite" className="mt-3 flex items-start gap-3">
        {isPending ? (
          <>
            <LoaderCircle aria-hidden className="size-5 shrink-0 animate-spin text-primary" />
            <p>Verificando a conexão…</p>
          </>
        ) : data ? (
          <>
            <CircleCheck aria-hidden className="size-5 shrink-0 text-success-foreground" />
            <div>
              <p className="font-semibold">Tudo funcionando</p>
              <p className="text-sm text-muted-foreground">API e banco de dados conectados.</p>
            </div>
          </>
        ) : (
          <>
            <CircleAlert aria-hidden className="size-5 shrink-0 text-destructive" />
            <div>
              <p className="font-semibold">Servidor indisponível</p>
              <p className="text-sm text-muted-foreground">{error?.message}</p>
            </div>
          </>
        )}
      </div>

      {!isPending && !data && (
        <Button className="mt-4" onClick={() => void refetch()} disabled={isFetching}>
          <RotateCw aria-hidden className={isFetching ? 'animate-spin' : undefined} />
          Tentar novamente
        </Button>
      )}
    </section>
  );
}
