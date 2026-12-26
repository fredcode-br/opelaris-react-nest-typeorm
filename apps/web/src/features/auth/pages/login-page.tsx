import { zodResolver } from '@hookform/resolvers/zod';
import { type LoginData, type LoginInput, loginSchema } from '@opelaris/shared';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, useLocation } from 'react-router';
import { FormField } from '@/components/form/form-field';
import { PasswordInput } from '@/components/form/password-input';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { applyApiErrors } from '@/lib/form-errors';
import { useAuth } from '@/providers/use-auth';
import { StartDemoButton } from '@/features/demo/components/start-demo-button';
import { useLogin } from '../api/auth-api';
import { AuthCard, FormAlert } from '../components/auth-card';

export default function LoginPage() {
  const { endReason } = useAuth();
  const location = useLocation();
  const login = useLogin();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<LoginInput, unknown, LoginData>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '', rememberMe: false },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      // Ao concluir, a sessão muda e a rota leva ao destino (?redirect=).
      await login.mutateAsync(values);
    } catch (error) {
      setFormError(applyApiErrors(error, form.setError, ['email', 'password']));
      form.resetField('password');
    }
  });

  const registerLink = `/cadastro${location.search}`;

  return (
    <AuthCard
      title="Entrar"
      description="Acesse sua conta do Opelaris."
      footer={
        <>
          Ainda não tem conta?{' '}
          <Link
            to={registerLink}
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            Criar conta
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        {endReason === 'expired' && !formError && (
          <p role="status" className="rounded-lg border bg-muted px-3 py-2 text-sm">
            Sua sessão expirou. Entre novamente para continuar.
          </p>
        )}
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
        <FormField label="Senha" error={errors.password?.message} required>
          {(control) => (
            <PasswordInput
              {...control}
              autoComplete="current-password"
              {...form.register('password')}
            />
          )}
        </FormField>
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-3">
          <Controller
            control={form.control}
            name="rememberMe"
            render={({ field }) => (
              <div className="flex items-center gap-2">
                <Checkbox
                  id="remember-me"
                  checked={field.value === true}
                  onCheckedChange={(checked) => field.onChange(checked === true)}
                />
                <Label htmlFor="remember-me" className="font-normal">
                  Manter conectado
                </Label>
              </div>
            )}
          />
          <Link
            to="/esqueci-senha"
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            Esqueci minha senha
          </Link>
        </div>
        <Button type="submit" disabled={isSubmitting} className="mt-2 w-full">
          {isSubmitting ? 'Entrando…' : 'Entrar'}
        </Button>
      </form>
      <StartDemoButton />
    </AuthCard>
  );
}
