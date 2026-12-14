import { cn } from '@/lib/cn';

/**
 * Marca do Opelaris: estrela de quatro pontas (Polaris) com a ponta norte mais longa —
 * a orientação ("seu norte"). Aprovada pelo PO em 14/12/2026.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('size-8 shrink-0', className)}>
      <rect width="32" height="32" rx="9" className="fill-primary" />
      <path
        d="M16 3.5 18.2 14.3 25 16.5 18.2 18.7 16 25 13.8 18.7 7 16.5 13.8 14.3Z"
        className="fill-primary-foreground"
      />
    </svg>
  );
}

export function Logo({
  className,
  showWordmark = true,
}: {
  className?: string;
  showWordmark?: boolean;
}) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      {showWordmark && <span className="text-lg font-semibold tracking-tight">Opelaris</span>}
    </span>
  );
}
