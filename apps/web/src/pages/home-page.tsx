import { BrandMark } from '@/components/brand-mark';
import { ApiStatus } from '@/features/system/components/api-status';

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-8 px-5 py-12">
      <header className="flex items-center gap-3">
        <BrandMark />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Opelaris</h1>
          <p className="text-muted-foreground">Seu norte financeiro.</p>
        </div>
      </header>

      <p className="text-base leading-relaxed">
        A fundação técnica do Opelaris está pronta. As telas de cadastro, contas e lançamentos
        chegam nas próximas etapas.
      </p>

      <ApiStatus />
    </main>
  );
}
