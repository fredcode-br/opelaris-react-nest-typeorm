import type { MailMessage } from './mail.service.js';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function firstName(fullName: string): string {
  return fullName.split(' ')[0] ?? fullName;
}

interface ActionMail {
  to: string;
  subject: string;
  greetingName: string;
  paragraphs: string[];
  action?: { label: string; url: string };
  footer: string;
}

/** Layout simples, legível em qualquer cliente de e-mail, com versão em texto. */
function buildMail({
  to,
  subject,
  greetingName,
  paragraphs,
  action,
  footer,
}: ActionMail): MailMessage {
  const greeting = `Olá, ${firstName(greetingName)}!`;
  const text = [
    greeting,
    '',
    ...paragraphs.flatMap((p) => [p, '']),
    ...(action ? [`${action.label}: ${action.url}`, ''] : []),
    footer,
    '',
    'Opelaris — Seu norte financeiro.',
  ].join('\n');

  const html = `<!doctype html>
<html lang="pt-BR"><body style="margin:0;background:#f8fafc;font-family:Segoe UI,Roboto,Arial,sans-serif;color:#0f172a">
<div style="max-width:520px;margin:0 auto;padding:32px 24px">
<p style="font-size:20px;font-weight:600;color:#176b57;margin:0 0 24px">Opelaris</p>
<div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:24px">
<p style="font-size:16px;margin:0 0 16px">${escapeHtml(greeting)}</p>
${paragraphs.map((p) => `<p style="font-size:15px;line-height:1.5;margin:0 0 16px">${escapeHtml(p)}</p>`).join('\n')}
${
  action
    ? `<p style="margin:24px 0"><a href="${escapeHtml(action.url)}" style="background:#176b57;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;display:inline-block">${escapeHtml(action.label)}</a></p>
<p style="font-size:13px;color:#586679;margin:0;word-break:break-all">Se o botão não funcionar, copie este endereço no navegador:<br>${escapeHtml(action.url)}</p>`
    : ''
}
</div>
<p style="font-size:13px;color:#586679;margin:16px 0 0">${escapeHtml(footer)}</p>
</div></body></html>`;

  return { to, subject, text, html };
}

export function verifyEmailMail(to: string, fullName: string, url: string): MailMessage {
  return buildMail({
    to,
    subject: 'Confirme seu e-mail no Opelaris',
    greetingName: fullName,
    paragraphs: ['Que bom ter você no Opelaris. Confirme seu e-mail para manter sua conta segura.'],
    action: { label: 'Confirmar e-mail', url },
    footer: 'O link vale por 24 horas. Se você não criou uma conta, ignore esta mensagem.',
  });
}

export function resetPasswordMail(to: string, fullName: string, url: string): MailMessage {
  return buildMail({
    to,
    subject: 'Redefinição de senha do Opelaris',
    greetingName: fullName,
    paragraphs: ['Recebemos um pedido para redefinir a senha da sua conta.'],
    action: { label: 'Criar nova senha', url },
    footer:
      'O link vale por 30 minutos e só pode ser usado uma vez. Se não foi você, ignore esta mensagem: sua senha continua a mesma.',
  });
}

export function confirmEmailChangeMail(to: string, fullName: string, url: string): MailMessage {
  return buildMail({
    to,
    subject: 'Confirme seu novo e-mail no Opelaris',
    greetingName: fullName,
    paragraphs: [
      'Confirme este endereço para que ele passe a ser o e-mail da sua conta no Opelaris.',
    ],
    action: { label: 'Confirmar novo e-mail', url },
    footer: 'O link vale por 24 horas. Se não foi você, ignore esta mensagem.',
  });
}

export function emailChangeRequestedMail(to: string, fullName: string): MailMessage {
  return buildMail({
    to,
    subject: 'Pedido de troca de e-mail no Opelaris',
    greetingName: fullName,
    paragraphs: [
      'Foi solicitada a troca do e-mail da sua conta. A troca só acontece depois da confirmação no novo endereço.',
      'Se não foi você, entre no Opelaris, troque sua senha e encerre as outras sessões em Configurações.',
    ],
    footer: 'Esta é uma mensagem automática de segurança.',
  });
}

export function passwordChangedMail(to: string, fullName: string): MailMessage {
  return buildMail({
    to,
    subject: 'Sua senha do Opelaris foi alterada',
    greetingName: fullName,
    paragraphs: [
      'A senha da sua conta acabou de ser alterada e as outras sessões foram encerradas.',
      'Se não foi você, use "Esqueci minha senha" na tela de entrada imediatamente.',
    ],
    footer: 'Esta é uma mensagem automática de segurança.',
  });
}
