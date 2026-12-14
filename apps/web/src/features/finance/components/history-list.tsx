import { History } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { type HistoryKind, useHistory } from '../api/finance-api';
import { formatDateTime } from '../lib/finance-format';

/** Histórico de alterações (RF033, RF046), mais recente primeiro. */
export function HistoryList({ kind, entityId }: { kind: HistoryKind; entityId: string }) {
  const history = useHistory(kind, entityId);
  return (
    <section aria-labelledby={`history-${entityId}`} className="space-y-2">
      <h3 id={`history-${entityId}`} className="flex items-center gap-2 text-sm font-semibold">
        <History aria-hidden className="size-4 text-muted-foreground" />
        Histórico
      </h3>
      {history.isLoading ? (
        <Skeleton className="h-16 w-full" />
      ) : history.isError ? (
        <p className="text-sm text-muted-foreground">Não foi possível carregar o histórico.</p>
      ) : (
        <ol className="space-y-2 border-l pl-4">
          {(history.data ?? []).map((event) => (
            <li key={event.id} className="text-sm">
              <p>{event.summary}</p>
              <p className="text-xs text-muted-foreground">{formatDateTime(event.createdAt)}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
