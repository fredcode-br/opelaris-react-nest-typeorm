import { useEffect } from 'react';

/** Título da aba: "Movimentações — Opelaris". Ajuda a orientação e os leitores de tela. */
export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = `${title} — Opelaris`;
  }, [title]);
}
