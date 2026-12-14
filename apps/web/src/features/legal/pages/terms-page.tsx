import { LegalDocument } from '../components/legal-document';

export default function TermsPage() {
  return (
    <LegalDocument title="Termos de uso">
      <h2>O serviço</h2>
      <p>
        O Opelaris é uma ferramenta gratuita de organização financeira pessoal. Ele registra e
        organiza as informações que você cadastra; não movimenta dinheiro, não se conecta a bancos e
        não oferece recomendação de investimentos.
      </p>
      <h2>Sua conta</h2>
      <ul>
        <li>
          Você é responsável pela veracidade dos dados informados e por manter sua senha em sigilo.
        </li>
        <li>
          Cada conta é pessoal. Avise-nos se suspeitar de uso indevido; você pode desconectar
          dispositivos em Configurações.
        </li>
      </ul>
      <h2>Uso adequado</h2>
      <p>
        Não é permitido usar o serviço para fins ilícitos, tentar acessar dados de outras pessoas ou
        prejudicar o funcionamento do sistema.
      </p>
      <h2>Disponibilidade</h2>
      <p>
        Trabalhamos para manter o serviço disponível e seus dados seguros, mas podem ocorrer
        interrupções para manutenção. Os valores exibidos dependem das informações que você
        registra.
      </p>
      <h2>Encerramento</h2>
      <p>
        Você pode excluir sua conta a qualquer momento em Configurações, o que apaga seus dados de
        forma definitiva.
      </p>
      <h2>Alterações</h2>
      <p>Mudanças relevantes nestes termos serão comunicadas no aplicativo.</p>
    </LegalDocument>
  );
}
