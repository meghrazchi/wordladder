import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';

type EmailPayload = { to: string; subject: string; html: string; from: string };

interface EmailProvider {
  send(data: EmailPayload): Promise<void>;
}

class SmtpProvider implements EmailProvider {
  constructor(private transporter: nodemailer.Transporter) {}

  async send(data: EmailPayload): Promise<void> {
    await this.transporter.sendMail(data);
  }
}

class SendmailProvider implements EmailProvider {
  constructor(private transporter: nodemailer.Transporter) {}

  async send(data: EmailPayload): Promise<void> {
    await this.transporter.sendMail(data);
  }
}

class LogProvider implements EmailProvider {
  constructor(private logger: Logger) {}
  async send(data: EmailPayload): Promise<void> {
    this.logger.log(`[MAIL MOCK] To: ${data.to} | Subject: ${data.subject} | Body: ${data.html}`);
  }
}

@Injectable()
export class MailerService {
  private readonly logger = new Logger(MailerService.name);
  private readonly provider: EmailProvider;
  private readonly from: string;

  constructor(private readonly configService: ConfigService) {
    const host = this.configService.get<string>('SMTP_HOST');
    const port = this.configService.get<number>('SMTP_PORT');
    const user = this.configService.get<string>('SMTP_USER');
    const pass = this.configService.get<string>('SMTP_PASS');
    const sendmailPath = this.configService.get<string>('SENDMAIL_PATH');
    this.from = this.configService.get<string>('MAIL_FROM') ?? 'no-reply@wort.app';

    // Prefer explicit SMTP when credentials are provided
    if (host && port && user && pass) {
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
      });
      this.provider = new SmtpProvider(transporter);
      this.logger.log('Mailer: using SMTP provider');
    } else if (sendmailPath) {
      // Use sendmail only when explicitly enabled
      const transporter = nodemailer.createTransport({
        sendmail: true,
        newline: 'unix',
        path: sendmailPath,
      });
      this.provider = new SendmailProvider(transporter);
      this.logger.log(`Mailer: using sendmail provider (${sendmailPath})`);
    } else {
      this.provider = new LogProvider(this.logger);
      this.logger.warn('Mailer: no email provider configured; falling back to log-only mode.');
    }
  }

  async sendMail(to: string, subject: string, html: string) {
    await this.provider.send({ to, subject, html, from: this.from });
  }
}
