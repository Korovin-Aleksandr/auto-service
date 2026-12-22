export type LoadingSnapshot = {
  requestCount: number;
  navigating: boolean;
  navigationOrigin: string | null;
};

const navigationTimeoutMs = 20_000;
const serverSnapshot: LoadingSnapshot = {
  requestCount: 0,
  navigating: false,
  navigationOrigin: null,
};

let snapshot: LoadingSnapshot = serverSnapshot;
let navigationTimer: number | null = null;
const listeners = new Set<() => void>();

export function normalizeLocation(pathname: string, search: string): string {
  const query = new URLSearchParams(search).toString();
  return query ? `${pathname}?${query}` : pathname;
}

function currentLocation(): string | null {
  if (typeof window === 'undefined') return null;
  return normalizeLocation(window.location.pathname, window.location.search);
}

function clearNavigationTimer() {
  if (typeof window !== 'undefined' && navigationTimer !== null) {
    window.clearTimeout(navigationTimer);
    navigationTimer = null;
  }
}

function updateSnapshot(next: LoadingSnapshot) {
  if (
    snapshot.requestCount === next.requestCount
    && snapshot.navigating === next.navigating
    && snapshot.navigationOrigin === next.navigationOrigin
  ) {
    return;
  }
  snapshot = next;
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeLoading(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getLoadingSnapshot(): LoadingSnapshot {
  return snapshot;
}

export function getServerLoadingSnapshot(): LoadingSnapshot {
  return serverSnapshot;
}

export function beginRequestLoading(): () => void {
  if (typeof window === 'undefined') return () => {};
  let finished = false;
  updateSnapshot({
    ...snapshot,
    requestCount: snapshot.requestCount + 1,
  });
  return () => {
    if (finished) return;
    finished = true;
    updateSnapshot({
      ...snapshot,
      requestCount: Math.max(0, snapshot.requestCount - 1),
    });
  };
}

export async function trackRequestLoading<T>(task: () => Promise<T>): Promise<T> {
  const stop = beginRequestLoading();
  try {
    return await task();
  } finally {
    stop();
  }
}

export function startNavigationLoading(targetHref?: string, options?: { fullReload?: boolean }): void {
  if (typeof window === 'undefined') return;
  const origin = currentLocation();
  if (targetHref && !options?.fullReload) {
    try {
      const destination = new URL(targetHref, window.location.href);
      if (destination.origin !== window.location.origin) return;
      if (destination.pathname.startsWith('/api/')) return;
      if (normalizeLocation(destination.pathname, destination.search) === origin) return;
    } catch {
      return;
    }
  }
  clearNavigationTimer();
  updateSnapshot({
    ...snapshot,
    navigating: true,
    navigationOrigin: options?.fullReload ? null : origin,
  });
  navigationTimer = window.setTimeout(() => {
    navigationTimer = null;
    updateSnapshot({
      ...snapshot,
      navigating: false,
      navigationOrigin: null,
    });
  }, navigationTimeoutMs);
}

export function stopNavigationLoading(): void {
  clearNavigationTimer();
  if (!snapshot.navigating && snapshot.navigationOrigin === null) return;
  updateSnapshot({
    ...snapshot,
    navigating: false,
    navigationOrigin: null,
  });
}
