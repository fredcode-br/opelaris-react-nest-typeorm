import { LinkIcon } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { AuthCard } from './auth-card';

interface InvalidLinkCardProps {
  title: string;
  description: string;
  action: { to: string; label: string };
}

export function InvalidLinkCard({ title, description, action }: InvalidLinkCardProps) {
  return (
    <AuthCard title={title}>
      <div role="alert" className="grid gap-4 text-sm">
        <LinkIcon aria-hidden className="size-8 text-muted-foreground" />
        <p>{description}</p>
        <Button asChild>
          <Link to={action.to}>{action.label}</Link>
        </Button>
      </div>
    </AuthCard>
  );
}
