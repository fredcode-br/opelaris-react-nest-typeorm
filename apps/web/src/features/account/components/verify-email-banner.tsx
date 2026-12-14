import { MailWarning } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useResendVerification } from '@/features/auth/api/auth-api';
import { ApiError } from '@/lib/http';
import { useAuth } from '@/providers/use-auth';

/** Aviso não bloqueante enquanto o e-mail não for confirmado. */
export function VerifyEmailBanner() {
  const { user } = useAuth();
  const resend = useResendVerification();
  if (!user || user.emailVerified) return null;

  const onResend = () =>
    resend.mutate(undefined, {
      onSuccess: () => toast.success(`Enviamos um novo link para ${user.email}.`),
      onError: (error) =>
        toast.error(error instanceof ApiError ? error.message : 'Não foi possível reenviar.'),
    });

  return (
    <div
      role="region"
      aria-label="Confirmação de e-mail"
      className="border-b bg-amber-50 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 text-sm md:px-6">
        <MailWarning aria-hidden className="size-4 shrink-0" />
        <p className="min-w-0 flex-1">
          Confirme seu e-mail <strong className="break-all">{user.email}</strong> pelo link que
          enviamos. Ele ajuda a recuperar a conta se você esquecer a senha.
        </p>
        <Button
          size="sm"
          variant="outline"
          className="bg-transparent"
          disabled={resend.isPending || resend.isSuccess}
          onClick={onResend}
        >
          {resend.isSuccess ? 'Link reenviado' : 'Reenviar link'}
        </Button>
      </div>
    </div>
  );
}
