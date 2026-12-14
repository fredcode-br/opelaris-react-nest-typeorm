import { LoaderCircle } from 'lucide-react';

/** Indicador exibido enquanto o código de uma página é carregado. */
export function PageLoader() {
  return (
    <div role="status" className="grid min-h-dvh place-items-center">
      <LoaderCircle aria-hidden className="size-6 animate-spin text-brand-500" />
      <span className="sr-only">Carregando…</span>
    </div>
  );
}
