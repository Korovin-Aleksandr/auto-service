import 'server-only';

import { toNextJsHandler } from 'better-auth/next-js';
import { z } from 'zod';

import { autoUrl } from '@/entities/auto';
import {
  authEmailSchema,
  changePasswordSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from '@/entities/session';
import { listActiveAutoTargets } from '@/server/garage/autos';

import { authBasePath, getAuth, getAuthOrigin, resetPasswordCallback, verifyEmailCallback } from './index';
import { adaptAuthResponse, authError, authJson, authRedirect, forwardedAuthHeaders } from './responses';

const postRoutes = new Map<string, { schema: z.ZodType<object>; serverFields?: object }>([
  ['/sign-up/email', { schema: signUpSchema, serverFields: { callbackURL: verifyEmailCallback } }],
  ['/sign-in/email', { schema: signInSchema }],
  ['/sign-out', { schema: z.strictObject({}) }],
  ['/get-session', { schema: z.strictObject({}) }],
  ['/send-verification-email', { schema: authEmailSchema, serverFields: { callbackURL: verifyEmailCallback } }],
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

  url.search = '';
  const headers = new Headers(request.headers);
  headers.delete('Content-Length');
  headers.set('Content-Type', 'application/json');
  const forwarded = new Request(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ ...parsed.data, ...route.serverFields }),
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
        const autos = await listActiveAutoTargets(userId).catch(() => []);
        const primary = autos.find((auto) => auto.isPrimary);
        if (primary) redirectTo = autoUrl(primary.id, primary.ownershipId);
      }
      return authJson({ success: true, redirectTo }, { headers: forwardedAuthHeaders(response) });
    }
    return await adaptAuthResponse(response, endpoint);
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

  const callback = isVerification ? verifyEmailCallback : resetPasswordCallback;
  const origin = getAuthOrigin();
  const fallback = new URL(callback, origin);
  fallback.searchParams.delete('status');
  fallback.searchParams.set('error', 'INVALID_TOKEN');
  const invalidLinkErrors = ['INVALID_TOKEN', 'TOKEN_EXPIRED', 'USER_NOT_FOUND', 'INVALID_USER'];

  if (isVerification && !url.searchParams.get('token')) return authRedirect(fallback);
  url.searchParams.set('callbackURL', callback);

  try {
    const response = await toNextJsHandler(getAuth()).GET(new Request(url, {
      method: 'GET',
      headers: request.headers,
      signal: request.signal,
    }));
    const location = response.headers.get('Location');
    if (response.status >= 300 && response.status < 400 && location) {
      const redirect = new URL(location, origin);
      if (redirect.origin === origin && redirect.pathname === fallback.pathname) {
        const error = redirect.searchParams.get('error');
        if (error && invalidLinkErrors.includes(error)) return authRedirect(fallback);
        const success = isVerification
          ? redirect.searchParams.get('status') === 'verified'
          : Boolean(redirect.searchParams.get('token'));
        if (!error && success) return authRedirect(redirect);
      }
    }
  } catch {
    console.error('[auth] Ошибка обработки ссылки из письма.');
  }
  fallback.searchParams.set('error', 'TEMPORARY_ERROR');
  return authRedirect(fallback);
}
