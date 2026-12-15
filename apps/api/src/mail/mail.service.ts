import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
}

/**
 * E-mail transport. Sends through SMTP when SMTP_HOST is set; otherwise it only logs the
 * message, which is what local development wants. A failed send is logged and does not
 * fail the request that triggered it.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transport: Transporter | null;
  private readonly from: string;

  constructor(private readonly config: ConfigService) {
    const host = this.config.get<string>('SMTP_HOST');
    const port = Number(this.config.get<string>('SMTP_PORT') ?? 587);
    const user = this.config.get<string>('SMTP_USER');
    const pass = this.config.get<string>('SMTP_PASS');
    this.from = this.config.get<string>('MAIL_FROM') ?? 'University ERP <no-reply@university.edu>';
    this.transport = host
      ? createTransport({
          host,
          port,
          secure: this.config.get<string>('SMTP_SECURE') === 'true' || port === 465,
          auth: user ? { user, pass } : undefined,
        })
      : null;
    if (!this.transport) this.logger.warn('SMTP_HOST is not set: e-mails are only written to the log');
  }

  async send(message: MailMessage): Promise<void> {
    if (!this.transport) {
      this.logger.log(`[MAIL → ${message.to}] ${message.subject}\n${stripHtml(message.html)}`);
      return;
    }
    try {
      await this.transport.sendMail({ from: this.from, to: message.to, subject: message.subject, html: message.html });
    } catch (err) {
      this.logger.error(`Could not send "${message.subject}" to ${message.to}: ${(err as Error).message}`);
    }
  }
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}
