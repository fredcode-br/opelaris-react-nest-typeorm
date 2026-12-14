import { Suspense } from 'react';
import { Link, Outlet } from 'react-router';
import { Logo } from '@/components/brand/logo';
import { PageLoader } from '@/components/page-loader';
import { ThemeMenu } from './components/theme-menu';

/** Telas públicas (entrar, cadastro, recuperação, documentos legais): centradas e sem menus. */
export function AuthLayout() {
  return (
    <div className="flex min-h-dvh flex-col bg-muted/40">
      <header className="flex h-16 items-center justify-between px-4 md:px-6">
        <Link to="/" aria-label="Opelaris — início">
          <Logo />
        </Link>
        <ThemeMenu />
      </header>
      <main
        id="conteudo"
        className="flex flex-1 items-start justify-center px-4 pt-4 pb-12 sm:items-center"
      >
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  );
}
