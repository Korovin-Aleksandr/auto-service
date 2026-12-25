import 'server-only';

import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { headers } from 'next/headers';
import { cache } from 'react';

import { getDb } from '@/server/db';

import { scheduleAuthEmail } from './email';

export const authBasePath = '/api/auth';
export const verifyEmailCallback = '/verify-email?status=verified';
export const postVerifyRedirect = '/garage';
export const resetPasswordCallback = '/reset-password';

export function getAuthOrigin() {
  return new URL(process.env.BETTER_AUTH_URL ?? 'http://localhost:3000').origin;
}

function parseCsvEnv(value: string | undefined) {
  if (!value) return undefined;
  const items = value.split(',').map((item) => item.trim()).filter(Boolean);
  return items.length ? items : undefined;
}

function createAuth() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || new TextEncoder().encode(secret).length < 32) {
    throw new Error('Задайте BETTER_AUTH_SECRET длиной не менее 32 байт.');
  }
  const origin = getAuthOrigin();
  if (process.env.NODE_ENV === 'production' && !origin.startsWith('https://')) {
    throw new Error('BETTER_AUTH_URL должен использовать HTTPS в production.');
  }
  const trustedProxies = parseCsvEnv(process.env.BETTER_AUTH_TRUSTED_PROXIES);
  const ipAddressHeaders = parseCsvEnv(process.env.BETTER_AUTH_IP_HEADERS);

  return betterAuth({
    baseURL: origin,
    basePath: authBasePath,
    secret,
    database: drizzleAdapter(getDb(), { provider: 'pg', transaction: true }),
    user: {
      additionalFields: {
        role: {
          type: ['user', 'admin'],
          required: true,
          defaultValue: 'user',
          input: false,
        },
        frozenAt: {
          type: 'date',
          required: false,
          input: false,
        },
        frozenReason: {
          type: 'string',
          required: false,
          input: false,
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      autoSignIn: false,
      requireEmailVerification: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 3600,
      revokeSessionsOnPasswordReset: true,
      async sendResetPassword({ user, url }) {
        scheduleAuthEmail(user.email, 'Восстановление пароля', 'Чтобы задать новый пароль, откройте ссылку:\n\n' + url);
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: false,
      autoSignInAfterVerification: true,
      expiresIn: 3600,
      async sendVerificationEmail({ user, url }) {
        scheduleAuthEmail(user.email, 'Подтверждение электронной почты', 'Чтобы подтвердить адрес и войти в личный кабинет, откройте ссылку:\n\n' + url);
      },
    },
    session: {
      expiresIn: 30 * 24 * 60 * 60,
      updateAge: 24 * 60 * 60,
      freshAge: 24 * 60 * 60,
      cookieCache: { enabled: false },
      deferSessionRefresh: true,
    },
    rateLimit: {
      enabled: true,
      storage: 'database',
    },
    ...(trustedProxies || ipAddressHeaders ? {
      advanced: {
        ipAddress: {
          ...(trustedProxies ? { trustedProxies } : {}),
          ...(ipAddressHeaders ? { ipAddressHeaders } : {}),
        },
      },
    } : {}),
    logger: {
      level: 'warn',
      log(level, message) {
        if (level === 'error') console.error(`[auth] ${message}`);
        else if (level === 'warn') console.warn(`[auth] ${message}`);
      },
    },
    plugins: [nextCookies()],
  });
}

let auth: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  return (auth ??= createAuth());
}

export const getAuthSession = cache(async () => {
  const requestHeaders = await headers();
  return getAuth().api.getSession({ headers: requestHeaders });
});
