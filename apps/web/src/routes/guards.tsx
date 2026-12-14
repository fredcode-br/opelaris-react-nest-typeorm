import { Navigate, Outlet, useLocation } from 'react-router';
import { FullScreenLoader } from '@/components/page-loader';
import { safeRedirect } from '@/lib/safe-redirect';
import { useAuth } from '@/providers/use-auth';

/** Telas do app: exigem sessão; sem ela, vai para a entrada e volta depois. */
export function RequireAuth() {
  const { status, endReason } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <FullScreenLoader />;
  if (status === 'anonymous') {
    // Depois de "Sair", não volta para a página anterior ao entrar de novo.
    const target = location.pathname + location.search;
    const keep = target !== '/' && endReason !== 'logout';
    const search = keep ? `?redirect=${encodeURIComponent(target)}` : '';
    return <Navigate to={`/entrar${search}`} replace />;
  }
  return <Outlet />;
}

/** Entrar, cadastrar e recuperar senha: quem já está conectado vai para o app. */
export function RedirectIfAuthenticated() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <FullScreenLoader />;
  if (status === 'authenticated') {
    return (
      <Navigate to={safeRedirect(new URLSearchParams(location.search).get('redirect'))} replace />
    );
  }
  return <Outlet />;
}
