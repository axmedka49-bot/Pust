import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
}

/**
 * Pluggable e-mail transport.
 * Foundation ships a logger-only adapter; swap in SMTP/SendGrid/Postmark later.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService) {}

  async send(message: MailMessage): Promise<void> {
    this.logger.log(
      `[MAIL → ${message.to}] ${message.subject}\n${stripHtml(message.html)}`,
    );
    // TODO: wire real transport (nodemailer SMTP, SendGrid, etc.)
  }
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}