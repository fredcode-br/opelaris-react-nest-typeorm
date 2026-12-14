import { zodResolver } from '@hookform/resolvers/zod';
import { type RegisterData, type RegisterInput, registerSchema } from '@opelaris/shared';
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
import { useRegister } from '../api/auth-api';
import { AuthCard, FormAlert } from '../components/auth-card';

const linkClass = 'font-medium text-primary underline-offset-4 hover:underline';

export default function RegisterPage() {
  const location = useLocation();
  const register = useRegister();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<RegisterInput, unknown, RegisterData>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', phone: '', password: '', rememberMe: false },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await register.mutateAsync(values);
    } catch (error) {
      setFormError(
        applyApiErrors(error, form.setError, [
          'fullName',
          'email',
          'phone',
          'password',
          'acceptTerms',
        ]),
      );
    }
  });

  return (
    <AuthCard
      title="Criar conta"
      description="Gratuito. Leva menos de um minuto."
      footer={
        <>
          Já tem conta?{' '}
          <Link to={`/entrar${location.search}`} className={linkClass}>
            Entrar
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        <FormAlert message={formError} />
        <FormField label="Nome completo" error={errors.fullName?.message} required>
          {(control) => (
            <Input {...control} autoComplete="name" autoFocus {...form.register('fullName')} />
          )}
        </FormField>
        <FormField label="E-mail" error={errors.email?.message} required>
          {(control) => (
            <Input
              {...control}
              type="email"
              autoComplete="email"
              inputMode="email"
              {...form.register('email')}
            />
          )}
        </FormField>
        <FormField
          label="Telefone"
          error={errors.phone?.message}
          description="Com DDD. Usado só para suporte."
          required
        >
          {(control) => (
            <Input
              {...control}
              type="tel"
              autoComplete="tel-national"
              inputMode="tel"
              placeholder="(11) 91234-5678"
              {...form.register('phone')}
            />
          )}
        </FormField>
        <FormField
          label="Senha"
          error={errors.password?.message}
          description="Pelo menos 8 caracteres. Uma frase fácil de lembrar é uma boa senha."
          required
        >
          {(control) => (
            <PasswordInput
              {...control}
              autoComplete="new-password"
              {...form.register('password')}
            />
          )}
        </FormField>
        <Controller
          control={form.control}
          name="acceptTerms"
          render={({ field, fieldState }) => (
            <div className="grid gap-1.5">
              <div className="flex items-start gap-2">
                <Checkbox
                  id="accept-terms"
                  className="mt-0.5"
                  checked={field.value === true}
                  onCheckedChange={(checked) => field.onChange(checked === true ? true : undefined)}
                  aria-invalid={Boolean(fieldState.error)}
                  aria-describedby={fieldState.error ? 'accept-terms-error' : undefined}
                />
                <Label htmlFor="accept-terms" className="block leading-snug font-normal">
                  Li e aceito os{' '}
                  <Link to="/termos" target="_blank" className={linkClass}>
                    Termos de uso
                  </Link>{' '}
                  e a{' '}
                  <Link to="/privacidade" target="_blank" className={linkClass}>
                    Política de privacidade
                  </Link>
                  .
                </Label>
              </div>
              {fieldState.error && (
                <p
                  id="accept-terms-error"
                  role="alert"
                  className="text-sm font-medium text-destructive"
                >
                  {fieldState.error.message}
                </p>
              )}
            </div>
          )}
        />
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
                Manter conectado neste dispositivo
              </Label>
            </div>
          )}
        />
        <Button type="submit" disabled={isSubmitting} className="mt-2 w-full">
          {isSubmitting ? 'Criando conta…' : 'Criar conta'}
        </Button>
      </form>
    </AuthCard>
  );
}
