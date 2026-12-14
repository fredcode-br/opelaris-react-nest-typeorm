import { CircleAlert, CircleCheck, LoaderCircle, RotateCw } from 'lucide-react';
import { useApiHealth } from '../api/use-api-health';

/** Mostra, com dados reais, se a API e o banco de dados estão acessíveis. */
export function ApiStatus() {
  const { data, error, isPending, isFetching, refetch } = useApiHealth();

  return (
    <section
      aria-labelledby="api-status-title"
      className="rounded-(--radius-card) border border-border bg-surface p-5 shadow-sm"
    >
      <h2 id="api-status-title" className="text-sm font-medium text-muted-foreground">
        Status do sistema
      </h2>

      <div role="status" aria-live="polite" className="mt-3 flex items-start gap-3">
        {isPending ? (
          <>
            <LoaderCircle aria-hidden className="size-5 shrink-0 animate-spin text-brand-500" />
            <p>Verificando a conexão…</p>
          </>
        ) : data ? (
          <>
            <CircleCheck aria-hidden className="size-5 shrink-0 text-success" />
            <div>
              <p className="font-semibold">Tudo funcionando</p>
              <p className="text-sm text-muted-foreground">API e banco de dados conectados.</p>
            </div>
          </>
        ) : (
          <>
            <CircleAlert aria-hidden className="size-5 shrink-0 text-danger" />
            <div>
              <p className="font-semibold">Servidor indisponível</p>
              <p className="text-sm text-muted-foreground">{error?.message}</p>
            </div>
          </>
        )}
      </div>

      {!isPending && !data && (
        <button
          type="button"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-lg bg-brand-700 px-4 text-sm font-medium text-white transition-colors hover:bg-brand-600 disabled:opacity-60"
        >
          <RotateCw aria-hidden className={isFetching ? 'size-4 animate-spin' : 'size-4'} />
          Tentar novamente
        </button>
      )}
    </section>
  );
}
