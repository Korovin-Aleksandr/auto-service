import 'server-only';

import { GarageError } from '@/server/garage/access';

/** Простой in-memory лимитер загрузок: достаточен для одного инстанса первого релиза. */
const WINDOW_MS = 10 * 60 * 1000;
const LIMIT = 30;
const PRUNE_THRESHOLD = 1000;

const hits = new Map<string, { count: number; resetAt: number }>();

function pruneExpired(now: number) {
  for (const [key, value] of hits) {
    if (value.resetAt <= now) hits.delete(key);
  }
}

export function checkUploadRateLimit(userId: string) {
  const now = Date.now();
  if (hits.size >= PRUNE_THRESHOLD) pruneExpired(now);
  const entry = hits.get(userId);
  if (!entry || entry.resetAt <= now) {
    hits.set(userId, { count: 1, resetAt: now + WINDOW_MS });
    return;
  }
  entry.count += 1;
  if (entry.count > LIMIT) {
    throw new GarageError(429, 'RATE_LIMITED', 'Слишком много загрузок. Попробуйте через несколько минут.');
  }
}
