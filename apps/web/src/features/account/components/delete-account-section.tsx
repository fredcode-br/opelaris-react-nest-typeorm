import { zodResolver } from '@hookform/resolvers/zod';
import { type DeleteAccountInput, deleteAccountSchema } from '@opelaris/shared';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { FormField } from '@/components/form/form-field';
import { PasswordInput } from '@/components/form/password-input';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { FormAlert } from '@/features/auth/components/auth-card';
import { applyApiErrors } from '@/lib/form-errors';
import { useDeleteAccount } from '../api/account-api';
import { SettingsSection } from './settings-section';

export function DeleteAccountSection() {
  const remove = useDeleteAccount();
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<DeleteAccountInput>({
    resolver: zodResolver(deleteAccountSchema),
    defaultValues: { currentPassword: '', confirmation: '' as 'EXCLUIR' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await remove.mutateAsync(values);
      toast.success('Sua conta e todos os seus dados foram excluídos.');
    } catch (error) {
      setFormError(applyApiErrors(error, form.setError, ['currentPassword', 'confirmation']));
    }
  });

  return (
    <SettingsSection
      id="delete-account"
      title="Excluir conta"
      tone="danger"
      description="Apaga sua conta e todos os seus dados financeiros de forma imediata e definitiva."
    >
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) {
            form.reset();
            setFormError(null);
          }
        }}
      >
        <DialogTrigger asChild>
          <Button variant="destructive">Excluir minha conta</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir conta definitivamente?</DialogTitle>
            <DialogDescription>
              Todos os seus dados serão apagados agora e não poderão ser recuperados. Se quiser
              guardar alguma informação, faça isso antes.
            </DialogDescription>
          </DialogHeader>
          <form id="delete-account-form" onSubmit={onSubmit} noValidate className="grid gap-4">
            <FormAlert message={formError} />
            <FormField label="Senha atual" error={errors.currentPassword?.message} required>
              {(control) => (
                <PasswordInput
                  {...control}
                  autoComplete="current-password"
                  autoFocus
                  {...form.register('currentPassword')}
                />
              )}
            </FormField>
            <FormField
              label="Digite EXCLUIR para confirmar"
              error={errors.confirmation?.message}
              required
            >
              {(control) => (
                <Input
                  {...control}
                  autoComplete="off"
                  spellCheck={false}
                  {...form.register('confirmation')}
                />
              )}
            </FormField>
          </form>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancelar</Button>
            </DialogClose>
            <Button
              type="submit"
              form="delete-account-form"
              variant="destructive"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Excluindo…' : 'Excluir conta'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SettingsSection>
  );
}
