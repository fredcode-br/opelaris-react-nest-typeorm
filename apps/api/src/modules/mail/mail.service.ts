import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Inject, Injectable, Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import { APP_CONFIG } from '../../config/app-config.module.js';
import type { AppConfig } from '../../config/env.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const RESEND_TIMEOUT_MS = 10_000;

/**
 * Envio de e-mails transacionais (confirmação, recuperação, troca de e-mail).
 * - resend: produção, pela API HTTPS do Resend;
 * - smtp: produção, por SMTP (indisponível no Railway fora do plano Pro);
 * - none: produção ainda sem provedor; nada é enviado e um aviso sai na inicialização;
 * - file: desenvolvimento, grava cada mensagem como .eml em MAIL_OUTBOX_DIR;
 * - memory: testes, guarda as mensagens em `sent`.
 * Nunca registra o conteúdo (contém links com token) nem o destinatário nos logs.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter | null;
  /** Mensagens enviadas (somente no transporte "memory"). */
  readonly sent: MailMessage[] = [];

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {
    const { transport, smtpUrl } = config.mail;
    this.transporter =
      transport === 'smtp' && smtpUrl
        ? nodemailer.createTransport(smtpUrl)
        : transport === 'file'
          ? nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'unix' })
          : null;
    if (transport === 'none') {
      this.logger.warn('MAIL_TRANSPORT=none: nenhum e-mail será enviado.');
    }
  }

  async send(message: MailMessage): Promise<void> {
    const { transport, from, outboxDir } = this.config.mail;
    if (transport === 'none') return;
    if (transport === 'resend') return this.sendWithResend(message);
    if (transport === 'memory' || !this.transporter) {
      this.sent.push(message);
      return;
    }

    const info = (await this.transporter.sendMail({ from, ...message })) as { message?: Buffer };
    if (transport === 'file' && info.message) {
      const dir = resolve(outboxDir);
      await mkdir(dir, { recursive: true });
      const file = join(
        dir,
        `${new Date().toISOString().replace(/[:.]/g, '-')}-${slug(message.subject)}.eml`,
      );
      await writeFile(file, info.message);
      this.logger.log(`E-mail de desenvolvimento gravado em ${file}`);
    }
  }

  private async sendWithResend(message: MailMessage): Promise<void> {
    const { from, resendApiKey } = this.config.mail;
    const response = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, ...message }),
      signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
    });
    // Só o status: o corpo do erro pode repetir o destinatário.
    if (!response.ok) throw new Error(`Resend respondeu ${response.status}`);
  }
}

function slug(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
}
