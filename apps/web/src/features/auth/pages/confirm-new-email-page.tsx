import { useConfirmEmailChange } from '../api/auth-api';
import { TokenConfirmation } from '../components/token-confirmation';

export default function ConfirmNewEmailPage() {
  const mutation = useConfirmEmailChange();
  return (
    <TokenConfirmation
      mutation={mutation}
      pendingTitle="Confirmando novo e-mail"
      successTitle="E-mail alterado"
      successMessage="Pronto! A partir de agora, use o novo e-mail para entrar no Opelaris."
      invalidMessage="Links de troca de e-mail valem por 24 horas e só podem ser usados uma vez. Faça o pedido novamente em Configurações."
    />
  );
}
