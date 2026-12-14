import { zodResolver } from '@hookform/resolvers/zod';
import { type ChangePasswordInput, changePasswordSchema } from '@opelaris/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { FormField } from '@/components/form/form-field';
import { PasswordInput } from '@/components/form/password-input';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/features/auth/components/auth-card';
import { applyApiErrors } from '@/lib/form-errors';
import { useChangePassword } from '../api/account-api';
import { SettingsSection } from './settings-section';

export function PasswordSection() {
  const change = useChangePassword();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: '', newPassword: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await change.mutateAsync(values);
      form.reset();
      toast.success('Senha alterada. Os outros dispositivos foram desconectados.');
    } catch (error) {
      setFormError(applyApiErrors(error, form.setError, ['currentPassword', 'newPassword']));
    }
  });

  return (
    <SettingsSection
      id="password"
      title="Senha"
      description="Ao trocar a senha, os outros dispositivos conectados saem da conta."
    >
      <form onSubmit={onSubmit} noValidate className="grid items-start gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <FormAlert message={formError} />
        </div>
        <FormField label="Senha atual" error={errors.currentPassword?.message} required>
          {(control) => (
            <PasswordInput
              {...control}
              autoComplete="current-password"
              {...form.register('currentPassword')}
            />
          )}
        </FormField>
        <FormField
          label="Nova senha"
          error={errors.newPassword?.message}
          description="Pelo menos 8 caracteres."
          required
        >
          {(control) => (
            <PasswordInput
              {...control}
              autoComplete="new-password"
              {...form.register('newPassword')}
            />
          )}
        </FormField>
        <div className="sm:col-span-2">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : 'Alterar senha'}
          </Button>
        </div>
      </form>
    </SettingsSection>
  );
}
