'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useSyncExternalStore } from 'react';

import {
  getLoadingSnapshot,
  getServerLoadingSnapshot,
  normalizeLocation,
  startNavigationLoading,
  stopNavigationLoading,
  subscribeLoading,
} from '@/shared/lib/loading';

import { PageLoader } from './page-loader';

export function NavigationLoader() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const locationKey = normalizeLocation(pathname, searchParams.toString());
  const state = useSyncExternalStore(
    subscribeLoading,
    getLoadingSnapshot,
    getServerLoadingSnapshot,
  );

  useEffect(() => {
    stopNavigationLoading();
  }, [locationKey]);

  useEffect(() => {
    function handleClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest('a[href]');
      if (!(link instanceof HTMLAnchorElement)) return;
      if (link.hasAttribute('download')) return;
      const linkTarget = link.getAttribute('target');
      if (linkTarget && linkTarget !== '_self') return;

      startNavigationLoading(link.href);
    }

    function handleSubmit(event: SubmitEvent) {
      if (event.defaultPrevented) return;
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      // Only track explicit GET navigation forms (e.g. next/form filter forms).
      // Client-handled mutation forms without an action attribute manage loading via trackRequestLoading.
      if (!form.hasAttribute('action')) return;
      if ((form.getAttribute('method') ?? 'get').toLowerCase() !== 'get') return;
      if (form.target && form.target !== '_self') return;
      if (!form.noValidate && !form.checkValidity()) return;

      let destination: URL;
      try {
        destination = new URL(form.action, window.location.href);
      } catch {
        return;
      }
      if (destination.origin !== window.location.origin || destination.pathname.startsWith('/api/')) return;

      const params = new URLSearchParams();
      for (const [key, value] of new FormData(form).entries()) {
        if (typeof value === 'string') params.append(key, value);
      }
      destination.search = params.toString();
      startNavigationLoading(destination.href);
    }

    function handleReset() {
      stopNavigationLoading();
    }

    document.addEventListener('click', handleClick, true);
    document.addEventListener('submit', handleSubmit, true);
    window.addEventListener('pageshow', handleReset);
    window.addEventListener('offline', handleReset);
    return () => {
      document.removeEventListener('click', handleClick, true);
      document.removeEventListener('submit', handleSubmit, true);
      window.removeEventListener('pageshow', handleReset);
      window.removeEventListener('offline', handleReset);
      stopNavigationLoading();
    };
  }, []);

  const navigationPending = state.navigating
    && (state.navigationOrigin === null || state.navigationOrigin === locationKey);
  const pending = state.requestCount > 0 || navigationPending;

  if (!pending) return null;
  return <PageLoader overlay />;
}
