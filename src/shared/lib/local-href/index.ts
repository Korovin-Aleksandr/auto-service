const localOrigin = 'https://local.invalid';

export function localHref(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 2048 || !value.startsWith('/') || value.startsWith('//')) return undefined;
  try {
    const url = new URL(value, localOrigin);
    if (url.origin === localOrigin && !url.pathname.startsWith('//')) return url.pathname + url.search + url.hash;
  } catch {
    return undefined;
  }
}

export function withQueryParam(href: string, key: string, value?: string) {
  if (value === undefined) return href;
  const url = new URL(href, localOrigin);
  url.searchParams.set(key, value);
  return url.pathname + url.search + url.hash;
}
