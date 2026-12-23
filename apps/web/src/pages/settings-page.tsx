import { PageHeader } from '@/components/layout/page-header';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { DeleteAccountSection } from '@/features/account/components/delete-account-section';
import { EmailSection } from '@/features/account/components/email-section';
import { PasswordSection } from '@/features/account/components/password-section';
import { ProfileSection } from '@/features/account/components/profile-section';
import { SessionsSection } from '@/features/account/components/sessions-section';
import { SettingsSection } from '@/features/account/components/settings-section';
import { useDocumentTitle } from '@/hooks/use-document-title';
import { THEME_OPTIONS } from '@/lib/theme-options';
import type { ThemePreference } from '@/lib/theme';
import { useTheme } from '@/providers/theme-provider';
import { useAuth } from '@/providers/use-auth';

/** Configurações: conta, segurança, aparência e privacidade. */
export default function SettingsPage() {
  useDocumentTitle('Configurações');
  const { theme, setTheme } = useTheme();
  const { user } = useAuth();
  const isDemo = user?.isDemo === true;

  return (
    <div className="space-y-6">
      <PageHeader title="Configurações" description="Sua conta, segurança e preferências." />
      <ProfileSection />
      {isDemo ? (
        <SettingsSection
          id="demo-account"
          title="Conta de demonstração"
          description="E-mail, senha e exclusão ficam indisponíveis na demonstração. Para encerrar e apagar tudo, saia pela faixa no topo da página."
        >
          {null}
        </SettingsSection>
      ) : (
        <>
          <EmailSection />
          <PasswordSection />
        </>
      )}
      <SessionsSection />
      <SettingsSection
        id="appearance"
        title="Aparência"
        description="Tema da interface neste dispositivo."
      >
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
      </SettingsSection>
      {!isDemo && <DeleteAccountSection />}
    </div>
  );
}
