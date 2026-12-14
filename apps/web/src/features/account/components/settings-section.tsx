import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface SettingsSectionProps {
  id: string;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  tone?: 'default' | 'danger';
}

/** Bloco de Configurações com título ligado à região (navegação por leitores de tela). */
export function SettingsSection({
  id,
  title,
  description,
  children,
  tone = 'default',
}: SettingsSectionProps) {
  return (
    <section
      aria-labelledby={`${id}-title`}
      className={cn(
        'rounded-xl border bg-card p-5 shadow-xs',
        tone === 'danger' && 'border-destructive/40',
      )}
    >
      <h2
        id={`${id}-title`}
        className={cn('font-semibold', tone === 'danger' && 'text-destructive')}
      >
        {title}
      </h2>
      {description && <p className="mb-4 text-sm text-muted-foreground">{description}</p>}
      {!description && <div className="mb-4" />}
      {children}
    </section>
  );
}
