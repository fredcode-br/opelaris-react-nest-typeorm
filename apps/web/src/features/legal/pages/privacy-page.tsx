import { LegalDocument } from '../components/legal-document';

export default function PrivacyPage() {
  return (
    <LegalDocument title="Política de privacidade">
      <p>
        Esta política explica quais dados pessoais o Opelaris trata, para quê e quais são os seus
        direitos, conforme a Lei Geral de Proteção de Dados (Lei nº 13.709/2018).
      </p>
      <h2>Dados que coletamos</h2>
      <ul>
        <li>
          Cadastro: nome completo, e-mail, telefone e senha (guardada apenas de forma cifrada e
          irreversível).
        </li>
        <li>Foto de perfil, se você enviar uma.</li>
        <li>
          Os registros financeiros que você mesmo cadastra (contas, movimentações, cartões,
          categorias e metas).
        </li>
        <li>
          Nome e telefone das pessoas que você cadastrar para lembrar de vencimentos. Cadastre só
          quem concordou em receber as mensagens.
        </li>
        <li>
          Dados técnicos de acesso: tipo de navegador e sistema, datas de acesso, para listar seus
          dispositivos conectados e proteger a conta.
        </li>
      </ul>
      <p>
        Não pedimos nem guardamos número completo de cartão, código de segurança (CVV) ou senhas de
        banco.
      </p>
      <h2>Para que usamos</h2>
      <ul>
        <li>Prestar o serviço: mostrar seus saldos, gastos, faturas e relatórios.</li>
        <li>Segurança: autenticação, prevenção de acesso indevido e recuperação de senha.</li>
        <li>
          Comunicação essencial por e-mail: confirmação de endereço, recuperação de senha e avisos
          de segurança.
        </li>
        <li>O seu telefone é usado apenas para suporte.</li>
        <li>
          Lembretes de vencimento pelo WhatsApp às pessoas que você cadastrou, com o seu nome, o
          valor, o vencimento e a descrição, quando o envio está ligado.
        </li>
      </ul>
      <h2>Compartilhamento</h2>
      <p>
        Não vendemos nem compartilhamos seus dados para publicidade. Eles são processados apenas por
        fornecedores necessários para operar o serviço (hospedagem, envio de e-mail e WhatsApp), sob
        obrigação de confidencialidade.
      </p>
      <h2>Cookies</h2>
      <p>
        Usamos somente um cookie essencial para manter você conectado com segurança. Não usamos
        cookies de publicidade nem de rastreamento.
      </p>
      <h2>Seus direitos</h2>
      <p>
        Você pode acessar e corrigir seus dados em Configurações e excluir sua conta a qualquer
        momento. A exclusão apaga imediatamente sua conta e todos os seus dados financeiros;
        mantemos apenas um registro anônimo de que uma conta foi excluída.
      </p>
    </LegalDocument>
  );
}
