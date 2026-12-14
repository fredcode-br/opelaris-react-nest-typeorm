import { lazy, type ReactNode, Suspense, useMemo, useState } from 'react';
import { FinanceFormsContext, type FinanceSheet } from './finance-forms-context';

// Formulários carregados sob demanda: não pesam nas telas que não os usam.
const FinanceSheets = lazy(() => import('./finance-sheets'));

export function FinanceFormsProvider({ children }: { children: ReactNode }) {
  const [sheet, setSheet] = useState<FinanceSheet | null>(null);
  const value = useMemo(() => ({ open: setSheet, close: () => setSheet(null) }), []);
  return (
    <FinanceFormsContext value={value}>
      {children}
      {sheet && (
        <Suspense fallback={null}>
          <FinanceSheets sheet={sheet} onClose={value.close} onOpen={value.open} />
        </Suspense>
      )}
    </FinanceFormsContext>
  );
}
