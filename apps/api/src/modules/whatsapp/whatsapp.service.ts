import { Inject, Injectable, Logger } from '@nestjs/common';
import { APP_CONFIG } from '../../config/app-config.module.js';
import type { AppConfig } from '../../config/env.js';

export interface WhatsAppReminder {
  /** Telefone em E.164. */
  to: string;
  /** Variáveis {{1}}…{{n}} do modelo aprovado na Meta, na ordem. */
  params: string[];
}

/** O WhatsApp recusou a mensagem: com certeza não foi enviada, então pode ser tentada de novo. */
export class WhatsAppRejectedError extends Error {}

const TIMEOUT_MS = 10_000;
const LANGUAGE = 'pt_BR';

/**
 * Envio pela API oficial do WhatsApp (Cloud API da Meta).
 * - cloud: produção; fora de uma conversa aberta, só aceita modelos aprovados;
 * - none: nada é enviado (padrão);
 * - memory: testes, guarda as mensagens em `sent`.
 * Nunca registra telefone, nome ou valores nos logs.
 */
@Injectable()
export class WhatsAppService {
  private readonly logger = new Logger(WhatsAppService.name);
  /** Mensagens enviadas (somente no transporte "memory"). */
  readonly sent: WhatsAppReminder[] = [];

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  /**
   * O cadastro é aberto e as mensagens saem do número (e da conta) de quem opera o Opelaris:
   * só contas liberadas em WHATSAPP_ALLOWED_EMAILS enviam.
   */
  isActiveFor(user: { email: string; isDemo: boolean }): boolean {
    const { transport, allowedEmails } = this.config.whatsapp;
    return transport !== 'none' && !user.isDemo && allowedEmails.includes(user.email.toLowerCase());
  }

  async send(reminder: WhatsAppReminder): Promise<void> {
    const { transport, accessToken, phoneNumberId, templateName, apiVersion } =
      this.config.whatsapp;
    // A Meta recusa variáveis com quebra de linha, tabulação ou vários espaços seguidos.
    const params = reminder.params.map((value) => value.replace(/\s+/g, ' ').trim());
    if (transport === 'none') throw new WhatsAppRejectedError('Envio desligado');
    if (transport === 'memory') {
      this.sent.push({ to: reminder.to, params });
      return;
    }
    const response = await fetch(
      `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: reminder.to.replace(/\D/g, ''),
          type: 'template',
          template: {
            name: templateName,
            language: { code: LANGUAGE },
            components: [
              { type: 'body', parameters: params.map((text) => ({ type: 'text', text })) },
            ],
          },
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    if (response.ok) return;
    // Só status e código: o texto do erro pode repetir o telefone.
    const body = (await response.json().catch(() => null)) as { error?: { code?: number } } | null;
    const summary = `WhatsApp respondeu ${response.status} (código ${Number(body?.error?.code) || 'ausente'})`;
    this.logger.warn(summary);
    if (response.status < 500) throw new WhatsAppRejectedError(summary);
    throw new Error(summary);
  }
}
