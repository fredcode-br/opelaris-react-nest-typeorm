import { Suspense } from 'react';
import { Outlet } from 'react-router';
import { PageLoader } from '@/components/page-loader';
import { VerifyEmailBanner } from '@/features/account/components/verify-email-banner';
import { DemoBanner } from '@/features/demo/components/demo-banner';
import { FinanceFormsProvider } from '@/features/finance/components/finance-forms-provider';
import { useMediaQuery } from '@/hooks/use-media-query';
import { usePersistentState } from '@/hooks/use-persistent-state';
import { cn } from '@/lib/cn';
import { AppHeader } from './components/app-header';
import { MobileNav } from './components/mobile-nav';
import { QuickAddProvider } from './components/quick-add';
import { Sidebar } from './components/sidebar';

export const SIDEBAR_STORAGE_KEY = 'opelaris-sidebar-collapsed';

/** Estrutura das telas autenticadas: barra lateral, cabeçalho, conteúdo e navegação mobile. */
export function AppLayout() {
  // Sem preferência salva, o tablet começa com o menu recolhido para sobrar largura ao conteúdo.
  const isNarrow = useMediaQuery('(max-width: 1023.98px)');
  const [preference, setPreference] = usePersistentState<boolean | null>(SIDEBAR_STORAGE_KEY, null);
  const collapsed = preference ?? isNarrow;

  return (
    <FinanceFormsProvider>
      <QuickAddProvider>
        <a
          href="#conteudo"
          className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Pular para o conteúdo
        </a>
        <Sidebar collapsed={collapsed} />
        <div
          className={cn(
            'flex min-h-dvh flex-col transition-[padding] duration-200 ease-(--ease-standard)',
            collapsed ? 'md:pl-18' : 'md:pl-64',
          )}
        >
          <AppHeader
            sidebarCollapsed={collapsed}
            onToggleSidebar={() => setPreference(!collapsed)}
          />
          <DemoBanner />
          <VerifyEmailBanner />
          <main
            id="conteudo"
            tabIndex={-1}
            className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-28 outline-none md:px-6 md:pt-8 md:pb-10"
          >
            <Suspense fallback={<PageLoader />}>
              <Outlet />
            </Suspense>
          </main>
        </div>
        <MobileNav />
      </QuickAddProvider>
    </FinanceFormsProvider>
  );
}
