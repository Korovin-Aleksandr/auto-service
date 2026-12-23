import 'server-only';

import { GarageError } from './access';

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

function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  return realIp || 'unknown';
}

export function checkInvitePreviewRateLimit(request: Request) {
  const key = clientIp(request);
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
  if (entry.count > LIMIT) {
    throw new GarageError(429, 'RATE_LIMITED', 'Слишком много запросов. Попробуйте через несколько минут.');
  }
}
