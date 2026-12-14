import { useVerifyEmail } from '../api/auth-api';
import { TokenConfirmation } from '../components/token-confirmation';

export default function ConfirmEmailPage() {
  const mutation = useVerifyEmail();
  return (
    <TokenConfirmation
      mutation={mutation}
      pendingTitle="Confirmando e-mail"
      successTitle="E-mail confirmado"
      successMessage="Obrigado! Seu e-mail foi confirmado."
      invalidMessage="Links de confirmação valem por 24 horas e só podem ser usados uma vez. Você pode pedir um novo no aviso exibido no app."
    />
  );
}
