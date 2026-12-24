import 'server-only';

import { createHmac, timingSafeEqual } from 'node:crypto';

import { autoIdSchema } from '@/entities/auto';

const COVER_TOKEN_TTL_MS = 15 * 60 * 1000;

function getSigningSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('BETTER_AUTH_SECRET не задан для подписи токенов обложки.');
  }
  return secret;
}

function signPayload(payload: string): Buffer {
  return createHmac('sha256', getSigningSecret())
    .update(`public-cover:${payload}`)
    .digest();
}

export function createPublicCoverToken(attachmentId: string, nowMs = Date.now()): string {
  const exp = nowMs + COVER_TOKEN_TTL_MS;
  const payload = `${attachmentId}.${exp}`;
  const sig = signPayload(payload).toString('base64url');
  return `${payload}.${sig}`;
}

export function verifyPublicCoverToken(token: string, nowMs = Date.now()): string | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [rawId, rawExp, rawSig] = parts;

  const parsedId = autoIdSchema.safeParse(rawId);
  if (!parsedId.success) return null;

  const exp = Number(rawExp);
  if (!Number.isSafeInteger(exp) || exp <= nowMs) return null;

  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(rawSig, 'base64url');
  } catch {
    return null;
  }

  const expectedSig = signPayload(`${parsedId.data}.${exp}`);
  if (providedSig.length !== expectedSig.length) return null;
  if (!timingSafeEqual(providedSig, expectedSig)) return null;

  return parsedId.data;
}
