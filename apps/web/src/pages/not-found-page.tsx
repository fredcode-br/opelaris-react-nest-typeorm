import { Compass } from 'lucide-react';
import { Link } from 'react-router';
import { Logo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { useDocumentTitle } from '@/hooks/use-document-title';

export default function NotFoundPage() {
  useDocumentTitle('Página não encontrada');
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-6 px-5">
      <Logo />
      <div className="space-y-2">
        <Compass aria-hidden className="size-8 text-primary" />
        <h1 className="text-2xl font-semibold">Página não encontrada</h1>
        <p className="text-muted-foreground">O endereço acessado não existe ou foi alterado.</p>
      </div>
      <Button asChild className="w-fit">
        <Link to="/">Voltar ao início</Link>
      </Button>
    </main>
  );
}
