import 'server-only';

import { after } from 'next/server';
import nodemailer from 'nodemailer';
import { z } from 'zod';

const smtpConfigSchema = z.object({
  host: z.string().min(1),
  port: z.coerce.number().int().min(1).max(65535),
  security: z.enum(['none', 'starttls', 'tls']),
  from: z.email(),
  user: z.string().min(1).optional(),
  password: z.string().min(1).optional(),
});

function createMailer() {
  const isProduction = process.env.NODE_ENV === 'production';
  const config = smtpConfigSchema.parse({
    host: process.env.SMTP_HOST ?? (isProduction ? undefined : '127.0.0.1'),
    port: process.env.SMTP_PORT ?? (isProduction ? undefined : '1025'),
    security: process.env.SMTP_SECURITY ?? (isProduction ? 'starttls' : 'none'),
    from: process.env.SMTP_FROM ?? (isProduction ? undefined : 'no-reply@auto.example'),
    user: process.env.SMTP_USER || undefined,
    password: process.env.SMTP_PASSWORD || undefined,
  });

  if (Boolean(config.user) !== Boolean(config.password) || (config.user && config.security === 'none')) {
    throw new Error('SMTP: учётные данные должны использоваться с TLS.');
  }
  if (config.security === 'none' && !['127.0.0.1', 'localhost', '::1'].includes(config.host)) {
    throw new Error('SMTP без TLS разрешён только для локального Mailpit.');
  }

  return {
    from: config.from,
    transport: nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.security === 'tls',
      requireTLS: config.security === 'starttls',
      ignoreTLS: config.security === 'none',
      auth: config.user && config.password ? { user: config.user, pass: config.password } : undefined,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    }),
  };
}

let mailer: ReturnType<typeof createMailer> | undefined;

export function scheduleAuthEmail(to: string, subject: string, text: string) {
  after(async () => {
    try {
      const { from, transport } = (mailer ??= createMailer());
      await transport.sendMail({ from, to, subject, text });
    } catch {
      console.error('[auth] Ошибка отправки письма через SMTP.');
    }
  });
}
