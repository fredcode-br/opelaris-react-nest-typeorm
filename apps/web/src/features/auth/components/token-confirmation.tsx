import type { UseMutationResult } from '@tanstack/react-query';
import { CircleCheck, LoaderCircle } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { useHashToken } from '@/hooks/use-hash-token';
import { useAuth } from '@/providers/use-auth';
import { AuthCard } from './auth-card';
import { InvalidLinkCard } from './invalid-link-card';

interface TokenConfirmationProps {
  mutation: UseMutationResult<void, Error, string>;
  pendingTitle: string;
  successTitle: string;
  successMessage: string;
  invalidMessage: string;
}

/** Confirma automaticamente um link de e-mail (token no fragmento da URL). */
export function TokenConfirmation({
  mutation,
  pendingTitle,
  successTitle,
  successMessage,
  invalidMessage,
}: TokenConfirmationProps) {
  const token = useHashToken();
  const { status } = useAuth();
  const started = useRef(false);
  const { mutate } = mutation;

  useEffect(() => {
    if (token && !started.current) {
      started.current = true;
      mutate(token);
    }
  }, [token, mutate]);

  const destination =
    status === 'authenticated'
      ? { to: '/', label: 'Ir para o início' }
      : { to: '/entrar', label: 'Entrar' };

  if (!token || mutation.isError) {
    return (
      <InvalidLinkCard
        title="Link inválido ou expirado"
        description={invalidMessage}
        action={destination}
      />
    );
  }
  if (!mutation.isSuccess) {
    return (
      <AuthCard title={pendingTitle}>
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <LoaderCircle aria-hidden className="size-4 animate-spin" /> Confirmando…
        </p>
      </AuthCard>
    );
  }
  return (
    <AuthCard title={successTitle}>
      <div role="status" className="grid gap-4 text-sm">
        <CircleCheck aria-hidden className="size-8 text-primary" />
        <p>{successMessage}</p>
        <Button asChild>
          <Link to={destination.to}>{destination.label}</Link>
        </Button>
      </div>
    </AuthCard>
  );
}
