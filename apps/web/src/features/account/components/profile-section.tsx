import { zodResolver } from '@hookform/resolvers/zod';
import {
  formatBrazilianPhone,
  type UpdateProfileData,
  type UpdateProfileInput,
  updateProfileSchema,
} from '@opelaris/shared';
import { Camera, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormAlert } from '@/features/auth/components/auth-card';
import { applyApiErrors } from '@/lib/form-errors';
import { ApiError } from '@/lib/http';
import { useAuth } from '@/providers/use-auth';
import { useRemoveAvatar, useUpdateProfile, useUploadAvatar } from '../api/account-api';
import { SettingsSection } from './settings-section';
import { UserAvatar } from './user-avatar';

const ACCEPTED_IMAGES = 'image/jpeg,image/png,image/webp';
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function ProfileSection() {
  const { user } = useAuth();
  const update = useUpdateProfile();
  const upload = useUploadAvatar();
  const removeAvatar = useRemoveAvatar();
  const fileInput = useRef<HTMLInputElement>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<UpdateProfileInput, unknown, UpdateProfileData>({
    resolver: zodResolver(updateProfileSchema),
    values: { fullName: user?.fullName ?? '', phone: user ? formatBrazilianPhone(user.phone) : '' },
  });
  const { errors, isSubmitting, isDirty } = form.formState;

  if (!user) return null;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await update.mutateAsync(values);
      toast.success('Perfil atualizado.');
    } catch (error) {
      setFormError(applyApiErrors(error, form.setError, ['fullName', 'phone']));
    }
  });

  const onFile = (file: File | undefined) => {
    if (fileInput.current) fileInput.current.value = '';
    if (!file) return;
    if (!ACCEPTED_IMAGES.split(',').includes(file.type)) {
      toast.error('Envie uma imagem JPG, PNG ou WebP.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error('A imagem deve ter no máximo 5 MB.');
      return;
    }
    upload.mutate(file, {
      onSuccess: () => toast.success('Foto atualizada.'),
      onError: (error) =>
        toast.error(error instanceof ApiError ? error.message : 'Não foi possível enviar a foto.'),
    });
  };

  return (
    <SettingsSection id="profile" title="Perfil" description="Seu nome e telefone de contato.">
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <UserAvatar className="size-16 text-lg" />
        <div className="flex flex-wrap gap-2">
          <input
            ref={fileInput}
            type="file"
            accept={ACCEPTED_IMAGES}
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(event) => onFile(event.target.files?.[0])}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={upload.isPending}
            onClick={() => fileInput.current?.click()}
          >
            <Camera aria-hidden />
            {upload.isPending ? 'Enviando…' : user.hasAvatar ? 'Trocar foto' : 'Adicionar foto'}
          </Button>
          {user.hasAvatar && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={removeAvatar.isPending}
              onClick={() =>
                removeAvatar.mutate(undefined, { onSuccess: () => toast.success('Foto removida.') })
              }
            >
              <Trash2 aria-hidden />
              Remover foto
            </Button>
          )}
        </div>
        <p className="w-full text-xs text-muted-foreground">JPG, PNG ou WebP, até 5 MB.</p>
      </div>

      <form onSubmit={onSubmit} noValidate className="grid items-start gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <FormAlert message={formError} />
        </div>
        <FormField label="Nome completo" error={errors.fullName?.message} required>
          {(control) => <Input {...control} autoComplete="name" {...form.register('fullName')} />}
        </FormField>
        <FormField label="Telefone" error={errors.phone?.message} required>
          {(control) => (
            <Input
              {...control}
              type="tel"
              autoComplete="tel-national"
              inputMode="tel"
              {...form.register('phone')}
            />
          )}
        </FormField>
        <div className="sm:col-span-2">
          <Button type="submit" disabled={isSubmitting || !isDirty}>
            {isSubmitting ? 'Salvando…' : 'Salvar alterações'}
          </Button>
        </div>
      </form>
    </SettingsSection>
  );
}
