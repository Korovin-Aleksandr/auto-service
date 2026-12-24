import 'server-only';

function parseCsvEnv(value: string | undefined): string[] {
  if (!value) return [];
  return value.split(',').map((item) => item.trim()).filter(Boolean);
}

/**
 * Извлекает IP клиента с учётом `BETTER_AUTH_IP_HEADERS` и `BETTER_AUTH_TRUSTED_PROXIES`.
 * Для `x-forwarded-for` идём справа налево, пропуская доверенные прокси, чтобы
 * клиент не мог обойти rate limit подменой левого элемента заголовка.
 */
export function getClientIp(request: Request): string {
  const configuredHeaders = parseCsvEnv(process.env.BETTER_AUTH_IP_HEADERS);
  const trustedProxies = new Set(parseCsvEnv(process.env.BETTER_AUTH_TRUSTED_PROXIES));
  const headerNames = configuredHeaders.length > 0 ? configuredHeaders : ['x-forwarded-for', 'x-real-ip'];

  for (const name of headerNames) {
    const raw = request.headers.get(name);
    if (!raw) continue;
    const lower = name.toLowerCase();
    if (lower === 'x-forwarded-for') {
      const parts = raw.split(',').map((part) => part.trim()).filter(Boolean);
      if (parts.length === 0) continue;
      if (trustedProxies.size > 0) {
        for (let i = parts.length - 1; i >= 0; i -= 1) {
          if (!trustedProxies.has(parts[i])) return parts[i];
        }
        return parts[0];
      }
      // Без явного списка прокси берём правый элемент (добавленный ближайшим reverse-proxy).
      return parts[parts.length - 1];
    }
    const trimmed = raw.trim();
    if (trimmed) return trimmed;
  }

  return 'unknown';
}
