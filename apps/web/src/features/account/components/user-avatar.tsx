import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/cn';
import { initialsOf } from '@/lib/initials';
import { useAuth } from '@/providers/use-auth';
import { useAvatarUrl } from '../api/account-api';

/** Foto do usuário ou, sem ela, as iniciais. */
export function UserAvatar({ className }: { className?: string }) {
  const { user } = useAuth();
  const url = useAvatarUrl();
  return (
    <Avatar aria-hidden className={cn('size-8', className)}>
      {url && <AvatarImage src={url} alt="" />}
      <AvatarFallback className="bg-accent font-medium text-primary">
        {user ? initialsOf(user.fullName) : ''}
      </AvatarFallback>
    </Avatar>
  );
}
