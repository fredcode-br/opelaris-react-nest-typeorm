import { zodResolver } from '@hookform/resolvers/zod';
import {
  formatBrazilianPhone,
  type Person,
  type PersonCreateData,
  type PersonCreateInput,
  personCreateSchema,
} from '@opelaris/shared';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { FormField } from '@/components/form/form-field';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { FormAlert } from '@/features/auth/components/auth-card';
import { applyApiErrors } from '@/lib/form-errors';
import { useCreatePerson, useUpdatePerson } from '../api/finance-api';

/** Cadastro e edição de pessoa, com o telefone que recebe os lembretes (Q-31). */
export function PersonFormDialog({ person, onClose }: { person?: Person; onClose: () => void }) {
  const create = useCreatePerson();
  const update = useUpdatePerson();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<PersonCreateInput, unknown, PersonCreateData>({
    resolver: zodResolver(personCreateSchema),
    defaultValues: {
      name: person?.name ?? '',
      phone: person ? formatBrazilianPhone(person.phone) : '',
      remindersEnabled: person?.remindersEnabled ?? true,
    },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      if (person) {
        await update.mutateAsync({ ...values, personId: person.id, version: person.version });
        toast.success('Pessoa atualizada.');
      } else {
        await create.mutateAsync(values);
        toast.success('Pessoa cadastrada.');
      }
      onClose();
    } catch (error) {
      setFormError(applyApiErrors(error, form.setError, ['name', 'phone', 'remindersEnabled']));
    }
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{person ? 'Editar pessoa' : 'Nova pessoa'}</DialogTitle>
          <DialogDescription>
            Quem deve pagar a você movimentações da sua conta ou do seu cartão.
          </DialogDescription>
        </DialogHeader>
        <form id="person-form" onSubmit={onSubmit} noValidate className="grid gap-4">
          <FormAlert message={formError} />
          <FormField label="Nome" error={errors.name?.message} required>
            {(control) => (
              <Input {...control} maxLength={80} autoComplete="off" {...form.register('name')} />
            )}
          </FormField>
          <FormField
            label="Telefone com WhatsApp"
            error={errors.phone?.message}
            description="Com DDD."
            required
          >
            {(control) => (
              <Input
                {...control}
                type="tel"
                inputMode="tel"
                autoComplete="off"
                placeholder="(11) 98765-4321"
                {...form.register('phone')}
              />
            )}
          </FormField>
          <Controller
            control={form.control}
            name="remindersEnabled"
            render={({ field }) => (
              <div className="space-y-1 rounded-lg border p-3">
                <label className="flex items-center gap-3 text-sm font-medium">
                  <Switch
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    aria-describedby="person-reminders-help"
                  />
                  Lembrar pelo WhatsApp antes do vencimento
                </label>
                <p id="person-reminders-help" className="text-xs text-muted-foreground">
                  Deixe ligado só se a pessoa concordou em receber as mensagens.
                </p>
              </div>
            )}
          />
        </form>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="person-form" disabled={isSubmitting}>
            {isSubmitting ? 'Salvando…' : person ? 'Salvar' : 'Cadastrar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
