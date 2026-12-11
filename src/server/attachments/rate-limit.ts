import 'server-only';

import { GarageError } from '@/server/garage/access';

/** Простой in-memory лимитер загрузок для одного инстанса с ограничением памяти. */
const WINDOW_MS = 10 * 60 * 1000;
const LIMIT = 30;
const MAX_ENTRIES = 10_000;
const PRUNE_INTERVAL_MS = 60 * 1000;

const hits = new Map<string, { count: number; resetAt: number }>();
let lastPrunedAt = 0;

function pruneExpired(now: number) {
  lastPrunedAt = now;
  for (const [key, value] of hits) {
    if (value.resetAt <= now) hits.delete(key);
  }
}

export function checkUploadRateLimit(userId: string) {
  const now = Date.now();
  if (hits.size >= MAX_ENTRIES || (hits.size >= 1000 && now - lastPrunedAt >= PRUNE_INTERVAL_MS)) {
    pruneExpired(now);
  }
  const entry = hits.get(userId);
  if (!entry || entry.resetAt <= now) {
    if (!entry && hits.size >= MAX_ENTRIES) {
      const oldestKey = hits.keys().next().value;
      if (oldestKey !== undefined) hits.delete(oldestKey);
    }
    hits.set(userId, { count: 1, resetAt: now + WINDOW_MS });
    return;
  }
  entry.count += 1;
  if (entry.count > LIMIT) {
    throw new GarageError(429, 'RATE_LIMITED', 'Слишком много загрузок. Попробуйте через несколько минут.');
  }
}
