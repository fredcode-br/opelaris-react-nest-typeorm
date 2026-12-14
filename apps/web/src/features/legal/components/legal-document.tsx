import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useDocumentTitle } from '@/hooks/use-document-title';

/** Versão dos documentos aceita no cadastro (gravada junto ao consentimento). */
export const LEGAL_VERSION_LABEL = '14/12/2026';

export function LegalDocument({ title, children }: { title: string; children: ReactNode }) {
  useDocumentTitle(title);
  return (
    <article className="w-full max-w-2xl rounded-2xl border bg-card p-6 shadow-sm sm:p-8 [&_h2]:mt-6 [&_h2]:mb-2 [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_p]:mb-3 [&_ul]:mb-3 [&_ul]:space-y-1">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Versão de {LEGAL_VERSION_LABEL} · versão preliminar, sujeita a revisão jurídica.
      </p>
      <div className="mt-6 text-sm leading-relaxed">{children}</div>
      <p className="mt-8 text-sm">
        <Link to="/" className="font-medium text-primary underline-offset-4 hover:underline">
          Voltar ao Opelaris
        </Link>
      </p>
    </article>
  );
}
