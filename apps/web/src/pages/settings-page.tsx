import { PageHeader } from '@/components/layout/page-header';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { THEME_OPTIONS } from '@/lib/theme-options';
import type { ThemePreference } from '@/lib/theme';
import { useTheme } from '@/providers/theme-provider';

/** Configurações. Perfil, segurança e privacidade entram na Etapa 4; aqui, a aparência. */
export default function SettingsPage() {
  useDocumentTitle('Configurações');
  const { theme, setTheme } = useTheme();

  return (
    <div className="space-y-6">
      <PageHeader title="Configurações" description="Preferências do Opelaris neste dispositivo." />
      <section
        aria-labelledby="appearance-title"
        className="rounded-xl border bg-card p-5 shadow-xs"
      >
        <h2 id="appearance-title" className="font-semibold">
          Aparência
        </h2>
        <p className="mb-4 text-sm text-muted-foreground">Escolha o tema da interface.</p>
        <RadioGroup
          aria-labelledby="appearance-title"
          value={theme}
          onValueChange={(value) => setTheme(value as ThemePreference)}
          className="grid gap-2 sm:grid-cols-3"
        >
          {THEME_OPTIONS.map(({ value, label, icon: Icon }) => (
            <Label
              key={value}
              htmlFor={`theme-${value}`}
              className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 font-normal has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-accent"
            >
              <RadioGroupItem id={`theme-${value}`} value={value} />
              <Icon aria-hidden className="size-4 text-muted-foreground" />
              {label}
            </Label>
          ))}
        </RadioGroup>
      </section>
    </div>
  );
}
