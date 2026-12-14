import type { SessionInfo } from '@opelaris/shared';
import { MonitorSmartphone } from 'lucide-react';
import { toast } from 'sonner';
import { ErrorState } from '@/components/feedback/error-state';
import { StateTag } from './state-tag';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/http';
import { useRevokeOtherSessions, useRevokeSession, useSessions } from '../api/account-api';
import { SettingsSection } from './settings-section';

const dateTime = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
});

function SessionRow({ session }: { session: SessionInfo }) {
  const revoke = useRevokeSession();
  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <MonitorSmartphone aria-hidden className="size-5 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 font-medium">
          {session.device}
          {session.current && <StateTag tone="good">Este dispositivo</StateTag>}
        </p>
        <p className="text-sm text-muted-foreground">
          Último acesso em {dateTime.format(new Date(session.lastUsedAt))} · Conectado em{' '}
          {dateTime.format(new Date(session.createdAt))}
          {session.persistent ? ' · Mantido conectado' : ''}
        </p>
      </div>
      {!session.current && (
        <Button
          variant="outline"
          size="sm"
          disabled={revoke.isPending}
          aria-label={`Desconectar ${session.device}`}
          onClick={() =>
            revoke.mutate(session.id, {
              onSuccess: () => toast.success('Dispositivo desconectado.'),
              onError: (error) =>
                toast.error(
                  error instanceof ApiError ? error.message : 'Não foi possível desconectar.',
                ),
            })
          }
        >
          Desconectar
        </Button>
      )}
    </li>
  );
}

export function SessionsSection() {
  const sessions = useSessions();
  const revokeOthers = useRevokeOtherSessions();
  const others = sessions.data?.filter((session) => !session.current).length ?? 0;

  return (
    <SettingsSection
      id="sessions"
      title="Dispositivos conectados"
      description="Onde sua conta está aberta. Desconecte o que não reconhecer."
    >
      {sessions.isPending && (
        <div className="grid gap-3" aria-busy>
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      )}
      {sessions.isError && (
        <ErrorState
          message={sessions.error instanceof ApiError ? sessions.error.message : 'Tente novamente.'}
          onRetry={() => void sessions.refetch()}
          isRetrying={sessions.isRefetching}
        />
      )}
      {sessions.data && (
        <>
          <ul className="divide-y">
            {sessions.data.map((session) => (
              <SessionRow key={session.id} session={session} />
            ))}
          </ul>
          {others > 0 && (
            <Button
              variant="outline"
              className="mt-3"
              disabled={revokeOthers.isPending}
              onClick={() =>
                revokeOthers.mutate(undefined, {
                  onSuccess: () => toast.success('Outros dispositivos desconectados.'),
                })
              }
            >
              Desconectar todos os outros
            </Button>
          )}
        </>
      )}
    </SettingsSection>
  );
}
