import 'server-only';

import { and, eq, gt } from 'drizzle-orm';
import { z } from 'zod';

import { sessionIdSchema, type AuthSessionListDto } from '@/entities/session';
import { getDb } from '@/server/db';
import { session } from '@/server/db/schema';

import { getAuth, getAuthOrigin } from './index';
import { adaptAuthResponse, authError, authJson, forwardedAuthHeaders } from './responses';

const sessionResultSchema = z.array(z.object({
  id: z.string(),
  createdAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
  userAgent: z.string().nullish().transform((value) => value ?? null),
}));

export async function listUserSessions(request: Request) {
  const headers = request.headers;
  try {
    const auth = getAuth();
    const current = await auth.api.getSession({ headers });
    if (!current?.user.emailVerified) return authError('UNAUTHENTICATED');

    const response = await auth.api.listSessions({ headers, asResponse: true });
    if (!response.ok) return await adaptAuthResponse(response);

    const sessions = sessionResultSchema.parse(await response.json());

    return authJson({
      sessions: sessions.map((item) => ({
        ...item,
        isCurrent: item.id === current.session.id,
      })),
    } satisfies AuthSessionListDto, { headers: forwardedAuthHeaders(response) });
  } catch {
    console.error('[auth] Ошибка получения списка сеансов.');
    return authError('INTERNAL_ERROR');
  }
}

export async function revokeUserSession(request: Request, sessionId: string) {
  const headers = request.headers;
  if (headers.get('Origin') !== getAuthOrigin()) return authError('FORBIDDEN');
  const parsed = sessionIdSchema.safeParse(sessionId);
  if (!parsed.success) return authError('VALIDATION_ERROR');

  try {
    const auth = getAuth();
    const current = await auth.api.getSession({ headers });
    if (!current?.user.emailVerified) return authError('UNAUTHENTICATED');

    const [target] = await getDb()
      .select({ token: session.token })
      .from(session)
      .where(and(eq(session.id, parsed.data), eq(session.userId, current.user.id), gt(session.expiresAt, new Date())))
      .limit(1);
    if (!target) return authError('SESSION_NOT_FOUND');

    const response = await auth.api.revokeSession({
      headers,
      body: { token: target.token },
      asResponse: true,
    });
    if (response.ok) {
      const data: unknown = await response.clone().json();
      if (!data || typeof data !== 'object' || !('status' in data) || data.status !== true) {
        return authError('INTERNAL_ERROR');
      }
    }
    return await adaptAuthResponse(response);
  } catch {
    console.error('[auth] Ошибка завершения сеанса.');
    return authError('INTERNAL_ERROR');
  }
}
