import { zodResolver } from '@hookform/resolvers/zod';
import { passwordSchema } from '@opelaris/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { z } from 'zod';
import { FormField } from '@/components/form/form-field';
import { PasswordInput } from '@/components/form/password-input';
import { Button } from '@/components/ui/button';
import { useHashToken } from '@/hooks/use-hash-token';
import { applyApiErrors } from '@/lib/form-errors';
import { useResetPassword } from '../api/auth-api';
import { AuthCard, FormAlert } from '../components/auth-card';
import { InvalidLinkCard } from '../components/invalid-link-card';

const formSchema = z.object({ password: passwordSchema });

export default function ResetPasswordPage() {
  const token = useHashToken();
  const navigate = useNavigate();
  const reset = useResetPassword();
  const [formError, setFormError] = useState<string | null>(null);
  const [linkInvalid, setLinkInvalid] = useState(false);
  const form = useForm<z.input<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { password: '' },
  });
  const { errors, isSubmitting } = form.formState;

  if (!token || linkInvalid) {
    return (
      <InvalidLinkCard
        title="Link inválido ou expirado"
        description="Links de recuperação valem por 30 minutos e só podem ser usados uma vez. Peça um novo."
        action={{ to: '/esqueci-senha', label: 'Pedir novo link' }}
      />
    );
  }

  const onSubmit = form.handleSubmit(async ({ password }) => {
    setFormError(null);
    try {
      await reset.mutateAsync({ token, password });
      toast.success('Senha redefinida. Entre com a nova senha.');
      void navigate('/entrar', { replace: true });
    } catch (error) {
      const message = applyApiErrors(error, form.setError, ['password']);
      if (error instanceof Error && 'code' in error && error.code === 'INVALID_LINK')
        setLinkInvalid(true);
      else setFormError(message);
    }
  });

  return (
    <AuthCard
      title="Criar nova senha"
      description="Por segurança, você sairá de todos os dispositivos conectados."
      footer={
        <Link to="/entrar" className="font-medium text-primary underline-offset-4 hover:underline">
          Voltar para entrar
        </Link>
      }
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        <FormAlert message={formError} />
        <FormField
          label="Nova senha"
          error={errors.password?.message}
          description="Pelo menos 8 caracteres."
          required
        >
          {(control) => (
            <PasswordInput
              {...control}
              autoComplete="new-password"
              autoFocus
              {...form.register('password')}
            />
          )}
        </FormField>
        <Button type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting ? 'Salvando…' : 'Salvar nova senha'}
        </Button>
      </form>
    </AuthCard>
  );
}
