import { zodResolver } from '@hookform/resolvers/zod';
import { type ForgotPasswordInput, forgotPasswordSchema } from '@opelaris/shared';
import { MailCheck } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { applyApiErrors } from '@/lib/form-errors';
import { useForgotPassword } from '../api/auth-api';
import { AuthCard, FormAlert } from '../components/auth-card';

export default function ForgotPasswordPage() {
  const forgot = useForgotPassword();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ email }) => {
    setFormError(null);
    try {
      await forgot.mutateAsync(email);
      setSentTo(email);
    } catch (error) {
      setFormError(applyApiErrors(error, form.setError, ['email']));
    }
  });

  const back = (
    <Link to="/entrar" className="font-medium text-primary underline-offset-4 hover:underline">
      Voltar para entrar
    </Link>
  );

  if (sentTo) {
    return (
      <AuthCard title="Verifique seu e-mail" footer={back}>
        <div role="status" className="grid gap-3 text-sm">
          <MailCheck aria-hidden className="size-8 text-primary" />
          <p>
            Se houver uma conta com <strong className="break-all">{sentTo}</strong>, enviamos um
            link para criar uma nova senha. Ele vale por 30 minutos e pode ser usado uma vez.
          </p>
          <p className="text-muted-foreground">
            Não chegou? Confira a caixa de spam ou tente de novo em alguns minutos.
          </p>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Recuperar senha"
      description="Informe o e-mail da sua conta e enviaremos um link para criar uma nova senha."
      footer={back}
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        <FormAlert message={formError} />
        <FormField label="E-mail" error={errors.email?.message} required>
          {(control) => (
            <Input
              {...control}
              type="email"
              autoComplete="email"
              inputMode="email"
              autoFocus
              {...form.register('email')}
            />
          )}
        </FormField>
        <Button type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting ? 'Enviando…' : 'Enviar link'}
        </Button>
      </form>
    </AuthCard>
  );
}
