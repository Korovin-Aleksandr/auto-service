import 'server-only';

import { toNextJsHandler } from 'better-auth/next-js';
import { eq } from 'drizzle-orm';
import { z } from 'zod';

import { autoUrl } from '@/entities/auto';
import {
  authEmailSchema,
  changePasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from '@/entities/session';
import { getDb } from '@/server/db';
import { session as sessionTable, user as userTable } from '@/server/db/schema';
import { listActiveAutoTargets } from '@/server/garage/autos';
import { previewInvite } from '@/server/garage/coauthors';

import { authBasePath, getAuth, getAuthOrigin, postVerifyRedirect, resetPasswordCallback, verifyEmailCallback } from './index';
import { adaptAuthResponse, authError, authJson, authRedirect, forwardedAuthHeaders } from './responses';

const inviteTokenCookiePattern = /(?:^|;\s*)auto_invite_token=([A-Za-z0-9_-]{20,128})(?:;|$)/;
const invitePathPattern = /^\/invite\/([A-Za-z0-9_-]{20,128})$/;
const clearInviteCookieHeader = 'auto_invite_token=; Path=/; Max-Age=0; SameSite=Lax';

function readInviteTokenCookie(request: Request): string | null {
  const cookieHeader = request.headers.get('cookie') ?? '';
  return inviteTokenCookiePattern.exec(cookieHeader)?.[1] ?? null;
}

async function resolveActiveInviteToken(token: string | null): Promise<{ token: string | null; stale: boolean }> {
  if (!token) return { token: null, stale: false };
  const preview = await previewInvite(token).catch(() => ({ status: 'not_found' as const }));
  return preview.status === 'valid' ? { token, stale: false } : { token: null, stale: true };
}

async function resolveVerifyCallback(raw: string | null, fallbackToken: string | null) {
  const rawMatch = raw ? invitePathPattern.exec(raw) : null;
  if (rawMatch) {
    const active = await resolveActiveInviteToken(rawMatch[1]);
    if (active.token) return { callback: `/invite/${active.token}`, staleCookie: false };
    return { callback: postVerifyRedirect, staleCookie: Boolean(fallbackToken) };
  }
  const activeFallback = await resolveActiveInviteToken(fallbackToken);
  if (activeFallback.token) return { callback: `/invite/${activeFallback.token}`, staleCookie: false };
  return { callback: postVerifyRedirect, staleCookie: activeFallback.stale };
}

const postRoutes = new Map<string, { schema: z.ZodType<object>; serverFields?: object }>([
  ['/sign-up/email', { schema: signUpSchema }],
  ['/sign-in/email', { schema: signInSchema }],
  ['/sign-out', { schema: z.strictObject({}) }],
  ['/get-session', { schema: z.strictObject({}) }],
  ['/send-verification-email', { schema: authEmailSchema }],
  ['/request-password-reset', { schema: authEmailSchema, serverFields: { redirectTo: resetPasswordCallback } }],
  ['/reset-password', { schema: resetPasswordSchema }],
  ['/change-password', { schema: changePasswordSchema, serverFields: { revokeOtherSessions: true } }],
]);

const maxAuthBodyBytes = 16_384;

function authEndpoint(url: URL) {
  return url.pathname.startsWith(authBasePath + '/') ? url.pathname.slice(authBasePath.length) : '';
}

function unknownAuthEndpoint() {
  return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
}

export async function handleAuthPost(request: Request) {
  const url = new URL(request.url);
  const endpoint = authEndpoint(url);
  const route = postRoutes.get(endpoint);
  if (!route) return unknownAuthEndpoint();

  const declaredLength = request.headers.get('content-length');
  if (declaredLength !== null) {
    const parsedLength = Number(declaredLength);
    if (!Number.isFinite(parsedLength) || parsedLength > maxAuthBodyBytes) {
      return authError('VALIDATION_ERROR');
    }
  }
  const body = await request.text().catch(() => null);
  if (body === null || Buffer.byteLength(body, 'utf8') > maxAuthBodyBytes) {
    return authError('VALIDATION_ERROR');
  }

  let input: unknown = {};
  if (body !== '') {
    const contentType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
    if (contentType !== 'application/json') return authError('VALIDATION_ERROR');

    try {
      input = JSON.parse(body);
    } catch {
      return authError('VALIDATION_ERROR');
    }
  }

  const parsed = route.schema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors = new Map<string, string[]>();
    for (const issue of parsed.error.issues) {
      const field = issue.path[0];
      if (typeof field === 'string') {
        fieldErrors.set(field, [...(fieldErrors.get(field) ?? []), issue.message]);
      }
    }
    return authError('VALIDATION_ERROR', { fieldErrors: Object.fromEntries(fieldErrors) });
  }

  const rawInviteToken = endpoint === '/sign-up/email' || endpoint === '/send-verification-email' || endpoint === '/sign-in/email'
    ? readInviteTokenCookie(request)
    : null;
  const { token: inviteToken, stale: staleInviteCookie } = await resolveActiveInviteToken(rawInviteToken);
  const dynamicFields = endpoint === '/sign-up/email' || endpoint === '/send-verification-email'
    ? { callbackURL: inviteToken ? `/invite/${inviteToken}` : postVerifyRedirect }
    : undefined;

  url.search = '';
  const headers = new Headers(request.headers);
  headers.delete('Content-Length');
  headers.set('Content-Type', 'application/json');
  const forwarded = new Request(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ ...parsed.data, ...route.serverFields, ...dynamicFields }),
    signal: request.signal,
  });

  try {
    const response = await toNextJsHandler(getAuth()).POST(forwarded);
    if (endpoint === '/sign-in/email' && response.ok) {
      let redirectTo = '/garage';
      const data: unknown = await response.json().catch(() => null);
      const userId = data && typeof data === 'object' && 'user' in data
        && data.user && typeof data.user === 'object' && 'id' in data.user && typeof data.user.id === 'string'
        ? data.user.id
        : null;
      if (userId) {
        const [accountRow] = await getDb()
          .select({ frozenAt: userTable.frozenAt })
          .from(userTable)
          .where(eq(userTable.id, userId));
        if (accountRow?.frozenAt) {
          await getDb().delete(sessionTable).where(eq(sessionTable.userId, userId));
          return authError('ACCOUNT_FROZEN');
        }
        if (inviteToken) {
          redirectTo = `/invite/${inviteToken}`;
        } else {
          const autos = await listActiveAutoTargets(userId).catch(() => []);
          const primary = autos.find((auto) => auto.isPrimary);
          if (primary) redirectTo = autoUrl(primary.id, primary.ownershipId);
        }
      }
      const responseHeaders = forwardedAuthHeaders(response);
      if (staleInviteCookie) responseHeaders.append('Set-Cookie', clearInviteCookieHeader);
      return authJson({ success: true, redirectTo }, { headers: responseHeaders });
    }
    if (endpoint === '/get-session' && response.ok) {
      const headers = forwardedAuthHeaders(response);
      const data: unknown = await response.json().catch(() => null);
      if (!data || typeof data !== 'object' || !('user' in data)) {
        return authError('UNAUTHENTICATED', { headers });
      }
      const u = (data as { user?: { id?: unknown; frozenAt?: unknown } }).user;
      if (u && u.frozenAt) {
        if (typeof u.id === 'string') {
          await getDb().delete(sessionTable).where(eq(sessionTable.userId, u.id));
        }
        return authError('ACCOUNT_FROZEN');
      }
      return authJson({ success: true }, { headers });
    }
    const adapted = await adaptAuthResponse(response, endpoint);
    if (staleInviteCookie) adapted.headers.append('Set-Cookie', clearInviteCookieHeader);
    return adapted;
  } catch {
    console.error('[auth] Ошибка обработки запроса авторизации.');
    return authError('INTERNAL_ERROR');
  }
}

export async function handleAuthGet(request: Request) {
  const url = new URL(request.url);
  const endpoint = authEndpoint(url);
  const isVerification = endpoint === '/verify-email';
  if (!isVerification && !/^\/reset-password\/[^/]+$/.test(endpoint)) {
    return unknownAuthEndpoint();
  }

  const fallbackBase = isVerification ? verifyEmailCallback : resetPasswordCallback;
  const origin = getAuthOrigin();
  const fallback = new URL(fallbackBase, origin);
  fallback.searchParams.delete('status');
  fallback.searchParams.set('error', 'INVALID_TOKEN');
  const invalidLinkErrors = ['INVALID_TOKEN', 'TOKEN_EXPIRED', 'USER_NOT_FOUND', 'INVALID_USER'];

  if (isVerification && !url.searchParams.get('token')) return authRedirect(fallback);
  const verifiedCallback = isVerification
    ? await resolveVerifyCallback(url.searchParams.get('callbackURL'), readInviteTokenCookie(request))
    : { callback: resetPasswordCallback, staleCookie: false };
  url.searchParams.set('callbackURL', verifiedCallback.callback);

  try {
    const response = await toNextJsHandler(getAuth()).GET(new Request(url, {
      method: 'GET',
      headers: request.headers,
      signal: request.signal,
    }));
    const location = response.headers.get('Location');
    if (response.status >= 300 && response.status < 400 && location) {
      const redirect = new URL(location, origin);
      if (redirect.origin === origin) {
        const error = redirect.searchParams.get('error');
        if (error && invalidLinkErrors.includes(error.toUpperCase())) return authRedirect(fallback);
        if (isVerification) {
          const allowedTarget = redirect.pathname === postVerifyRedirect || invitePathPattern.test(redirect.pathname);
          if (!error && allowedTarget) {
            const redirectHeaders = forwardedAuthHeaders(response);
            if (verifiedCallback.staleCookie) redirectHeaders.append('Set-Cookie', clearInviteCookieHeader);
            return authRedirect(redirect, redirectHeaders);
          }
        } else if (redirect.pathname === fallback.pathname && !error && Boolean(redirect.searchParams.get('token'))) {
          return authRedirect(redirect);
        }
      }
    }
  } catch {
    console.error('[auth] Ошибка обработки ссылки из письма.');
  }
  fallback.searchParams.set('error', 'TEMPORARY_ERROR');
  return authRedirect(fallback);
}
