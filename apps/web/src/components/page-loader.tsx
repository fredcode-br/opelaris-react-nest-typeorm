import { LoaderCircle } from 'lucide-react';
import { cn } from '@/lib/cn';

/** Indicador exibido enquanto o código de uma página é carregado. */
export function PageLoader({ fullScreen = false }: { fullScreen?: boolean }) {
  return (
    <div
      role="status"
      className={cn('grid place-items-center', fullScreen ? 'min-h-dvh' : 'min-h-64')}
    >
      <LoaderCircle aria-hidden className="size-6 animate-spin text-primary" />
      <span className="sr-only">Carregando…</span>
    </div>
  );
}

export function FullScreenLoader() {
  return <PageLoader fullScreen />;
}
