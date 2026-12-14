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

/**
 * Envio de e-mails transacionais (confirmação, recuperação, troca de e-mail).
 * - smtp: produção (provedor definido na Etapa 9 — Q-6);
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
  }

  async send(message: MailMessage): Promise<void> {
    const { transport, from, outboxDir } = this.config.mail;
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
