import 'server-only';

import type { AuthErrorDto, AuthSuccessDto } from '@/entities/session';

const noStore = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };

const errors = {
  VALIDATION_ERROR: [400, 'Проверьте введённые данные.'],
  INVALID_CREDENTIALS: [401, 'Неверный email или пароль.'],
  EMAIL_NOT_VERIFIED: [403, 'Сначала подтвердите адрес электронной почты.'],
  ACCOUNT_FROZEN: [403, 'Аккаунт заморожен. Обратитесь в поддержку.'],
  INVALID_TOKEN: [400, 'Ссылка недействительна или срок её действия истёк.'],
  UNAUTHENTICATED: [401, 'Войдите в аккаунт.'],
  SESSION_NOT_FRESH: [403, 'Войдите снова, чтобы посмотреть активные сеансы.'],
  FORBIDDEN: [403, 'Действие недоступно.'],
  SESSION_NOT_FOUND: [404, 'Сеанс не найден.'],
  RATE_LIMITED: [429, 'Слишком много запросов. Попробуйте позже.'],
  INTERNAL_ERROR: [500, 'Произошла ошибка. Попробуйте позже.'],
} satisfies Record<AuthErrorDto['code'], [number, string]>;

export function authJson(body: object, init?: ResponseInit) {
  const headers = new Headers(init?.headers);
  for (const [name, value] of Object.entries(noStore)) {
    headers.set(name, value);
  }
  return Response.json(body, { ...init, headers });
}

function authSuccess(headers?: Headers) {
  return authJson({ success: true } satisfies AuthSuccessDto, { headers });
}

export function authError(
  code: AuthErrorDto['code'],
  options?: { fieldErrors?: AuthErrorDto['fieldErrors']; headers?: Headers },
) {
  const [status, message] = errors[code];
  const body: AuthErrorDto = { code, message };
  if (options?.fieldErrors) {
    body.fieldErrors = options.fieldErrors;
  }
  return authJson(body, { status, headers: options?.headers });
}

export function forwardedAuthHeaders(response: Response) {
  const headers = new Headers(noStore);
  for (const cookie of response.headers.getSetCookie()) {
    headers.append('Set-Cookie', cookie);
  }
  const retryAfter = response.headers.get('Retry-After') ?? response.headers.get('X-Retry-After');
  if (retryAfter) headers.set('Retry-After', retryAfter);
  return headers;
}

export async function adaptAuthResponse(response: Response, endpoint?: string) {
  const headers = forwardedAuthHeaders(response);
  if (response.ok) {
    if (endpoint === '/get-session') {
      const session: unknown = await response.json().catch(() => null);
      if (!session) return authError('UNAUTHENTICATED', { headers });
    }
    return authSuccess(headers);
  }

  const data: unknown = await response.json().catch(() => null);
  const code = data && typeof data === 'object' && 'code' in data ? data.code : null;

  if (code === 'EMAIL_NOT_VERIFIED' || code === 'SESSION_NOT_FRESH' || code === 'INVALID_TOKEN') {
    return authError(code, { headers });
  }
  if (code === 'INVALID_EMAIL_OR_PASSWORD' || code === 'INVALID_PASSWORD') {
    return authError('INVALID_CREDENTIALS', { headers });
  }
  switch (response.status) {
    case 400:
    case 422:
      return authError('VALIDATION_ERROR', { headers });
    case 401:
      return authError(endpoint === '/sign-in/email' ? 'INVALID_CREDENTIALS' : 'UNAUTHENTICATED', { headers });
    case 403:
      return authError('FORBIDDEN', { headers });
    case 429:
      return authError('RATE_LIMITED', { headers });
    default:
      return authError('INTERNAL_ERROR', { headers });
  }
}

export function authRedirect(location: URL, extraHeaders?: Headers) {
  const headers = new Headers(extraHeaders);
  for (const [name, value] of Object.entries(noStore)) {
    headers.set(name, value);
  }
  headers.set('Location', location.href);
  return new Response(null, { status: 302, headers });
}
