import { cn } from '@/lib/cn';

/** Marca provisória: estrela de quatro pontas (Polaris). A versão final vem na Etapa 3. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('size-9', className)}>
      <rect width="32" height="32" rx="8" className="fill-brand-700" />
      <path d="M16 5l2.6 8.4L27 16l-8.4 2.6L16 27l-2.6-8.4L5 16l8.4-2.6z" fill="#fff" />
    </svg>
  );
}
