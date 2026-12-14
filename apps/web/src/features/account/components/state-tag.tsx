import { CircleCheck, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/cn';

/** Etiqueta de estado da conta com ícone + texto (mesmos pares de contraste das situações). */
export function StateTag({ tone, children }: { tone: 'good' | 'warning'; children: string }) {
  const Icon = tone === 'good' ? CircleCheck : TriangleAlert;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        tone === 'good'
          ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300'
          : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300',
      )}
    >
      <Icon aria-hidden className="size-3.5" />
      {children}
    </span>
  );
}
