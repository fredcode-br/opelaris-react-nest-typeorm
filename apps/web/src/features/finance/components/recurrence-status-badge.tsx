import { RECURRENCE_STATUS_LABELS, type RecurrenceStatus } from '@opelaris/shared';
import { CircleStop, type LucideIcon, Pause, Repeat } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

const ICONS: Record<RecurrenceStatus, LucideIcon> = {
  active: Repeat,
  paused: Pause,
  ended: CircleStop,
};

export function RecurrenceStatusBadge({ status }: { status: RecurrenceStatus }) {
  const Icon = ICONS[status];
  return (
    <Badge variant={status === 'active' ? 'secondary' : 'outline'}>
      <Icon aria-hidden />
      {RECURRENCE_STATUS_LABELS[status]}
    </Badge>
  );
}
