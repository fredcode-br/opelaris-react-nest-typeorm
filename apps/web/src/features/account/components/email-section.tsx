import { zodResolver } from '@hookform/resolvers/zod';
import { type ChangeEmailInput, changeEmailSchema } from '@opelaris/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { StateTag } from './state-tag';
import { FormField } from '@/components/form/form-field';
import { PasswordInput } from '@/components/form/password-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormAlert } from '@/features/auth/components/auth-card';
import { applyApiErrors } from '@/lib/form-errors';
import { useAuth } from '@/providers/use-auth';
import { useCancelEmailChange, useRequestEmailChange } from '../api/account-api';
import { SettingsSection } from './settings-section';

export function EmailSection() {
  const { user } = useAuth();
  const request = useRequestEmailChange();
  const cancel = useCancelEmailChange();
  const [editing, setEditing] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ChangeEmailInput>({
    resolver: zodResolver(changeEmailSchema),
    defaultValues: { newEmail: '', currentPassword: '' },
  });
  const { errors, isSubmitting } = form.formState;

  if (!user) return null;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await request.mutateAsync(values);
      form.reset();
      setEditing(false);
      toast.success('Enviamos um link de confirmação para o novo e-mail.');
    } catch (error) {
      setFormError(applyApiErrors(error, form.setError, ['newEmail', 'currentPassword']));
    }
  });

  return (
    <SettingsSection
      id="email"
      title="E-mail"
      description="Usado para entrar e para recuperar a senha."
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium break-all">{user.email}</span>
        {user.emailVerified ? (
          <StateTag tone="good">Confirmado</StateTag>
        ) : (
          <StateTag tone="warning">Não confirmado</StateTag>
        )}
      </div>

      {user.pendingEmail && (
        <div
          role="status"
          className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border bg-muted/50 p-3 text-sm"
        >
          <p className="min-w-0 flex-1">
            Aguardando confirmação de <strong className="break-all">{user.pendingEmail}</strong>.
            Abra o link enviado para esse endereço (válido por 24 horas).
          </p>
          <Button
            variant="outline"
            size="sm"
            disabled={cancel.isPending}
            onClick={() =>
              cancel.mutate(undefined, {
                onSuccess: () => toast.success('Troca de e-mail cancelada.'),
              })
            }
          >
            Cancelar troca
          </Button>
        </div>
      )}

      {editing ? (
        <form onSubmit={onSubmit} noValidate className="mt-4 grid items-start gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <FormAlert message={formError} />
          </div>
          <FormField label="Novo e-mail" error={errors.newEmail?.message} required>
            {(control) => (
              <Input
                {...control}
                type="email"
                autoComplete="email"
                inputMode="email"
                autoFocus
                {...form.register('newEmail')}
              />
            )}
          </FormField>
          <FormField label="Senha atual" error={errors.currentPassword?.message} required>
            {(control) => (
              <PasswordInput
                {...control}
                autoComplete="current-password"
                {...form.register('currentPassword')}
              />
            )}
          </FormField>
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Enviando…' : 'Enviar confirmação'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                form.reset();
                setFormError(null);
                setEditing(false);
              }}
            >
              Cancelar
            </Button>
          </div>
        </form>
      ) : (
        <Button variant="outline" className="mt-4" onClick={() => setEditing(true)}>
          Alterar e-mail
        </Button>
      )}
    </SettingsSection>
  );
}
