import { Link } from 'react-router';

export default function NotFoundPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-4 px-5">
      <h1 className="text-2xl font-semibold">Página não encontrada</h1>
      <p className="text-muted-foreground">O endereço acessado não existe ou foi alterado.</p>
      <Link
        to="/"
        className="inline-flex min-h-11 w-fit items-center rounded-lg bg-brand-700 px-4 font-medium text-white hover:bg-brand-600"
      >
        Voltar ao início
      </Link>
    </main>
  );
}
