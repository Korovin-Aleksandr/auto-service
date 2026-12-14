'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export function RefreshSession() {
  const router = useRouter();

  useEffect(() => {
    const controller = new AbortController();
    let nextCheck = 0;
    let pending = false;

    async function checkSession() {
      if (document.visibilityState !== 'visible' || pending || Date.now() < nextCheck) return;
      pending = true;
      nextCheck = Date.now() + 60_000;
      try {
        const response = await fetch('/api/auth/get-session', { method: 'POST', signal: controller.signal });
        if (response.status === 401 && !controller.signal.aborted) router.replace('/login');
        if (response.ok) nextCheck = Date.now() + 5 * 60_000;
      } catch {
        // При следующем взаимодействии проверка повторится.
      } finally {
        pending = false;
      }
    }

    void checkSession();

    const options = { signal: controller.signal };
    document.addEventListener('visibilitychange', checkSession, options);
    window.addEventListener('focus', checkSession, options);
    window.addEventListener('pointerdown', checkSession, options);
    window.addEventListener('keydown', checkSession, options);
    window.addEventListener('scroll', checkSession, { ...options, capture: true, passive: true });
    return () => controller.abort();
  }, [router]);

  return null;
}
