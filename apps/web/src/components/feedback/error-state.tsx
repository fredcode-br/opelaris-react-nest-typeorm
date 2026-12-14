import { CircleAlert, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

interface ErrorStateProps {
  title?: string;
  /** Mensagem já em pt-BR (normalmente `ApiError.message`). */
  message: string;
  onRetry?: () => void;
  isRetrying?: boolean;
  className?: string;
}

/** Erro com explicação e ação de recuperação. */
export function ErrorState({
  title = 'Não foi possível carregar',
  message,
  onRetry,
  isRetrying,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-card px-6 py-8 text-center',
        className,
      )}
    >
      <CircleAlert aria-hidden className="size-8 text-destructive" />
      <div className="max-w-sm space-y-1">
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">{message}</p>
      </div>
      {onRetry && (
        <Button variant="outline" onClick={onRetry} disabled={isRetrying}>
          <RotateCw aria-hidden className={cn(isRetrying && 'animate-spin')} />
          Tentar novamente
        </Button>
      )}
    </div>
  );
}
