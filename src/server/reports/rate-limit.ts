import 'server-only';

import { getClientIp } from '@/server/auth/client-ip';
import { GarageError } from '@/server/garage/access';

const WINDOW_MS = 10 * 60 * 1000;
const SEARCH_LIMIT = 25;
const MEDIA_LIMIT = 240;
const MAX_ENTRIES = 10_000;
const PRUNE_INTERVAL_MS = 60 * 1000;

type HitBucket = { count: number; resetAt: number };

function createIpLimiter(limit: number) {
  const hits = new Map<string, HitBucket>();
  let lastPrunedAt = 0;

  function pruneExpired(now: number) {
    lastPrunedAt = now;
    for (const [key, value] of hits) {
      if (value.resetAt <= now) hits.delete(key);
    }
  }

  return function check(request: Request) {
    const key = getClientIp(request);
    const now = Date.now();
    if (hits.size >= MAX_ENTRIES || (hits.size >= 1000 && now - lastPrunedAt >= PRUNE_INTERVAL_MS)) {
      pruneExpired(now);
    }
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      if (!entry && hits.size >= MAX_ENTRIES) {
        const oldestKey = hits.keys().next().value;
        if (oldestKey !== undefined) hits.delete(oldestKey);
      }
      hits.set(key, { count: 1, resetAt: now + WINDOW_MS });
      return;
    }
    entry.count += 1;
    if (entry.count > limit) {
      throw new GarageError(429, 'RATE_LIMITED', 'Слишком много запросов. Попробуйте через несколько минут.');
    }
  };
}

export const checkPublicSearchRateLimit = createIpLimiter(SEARCH_LIMIT);
export const checkPublicMediaRateLimit = createIpLimiter(MEDIA_LIMIT);
