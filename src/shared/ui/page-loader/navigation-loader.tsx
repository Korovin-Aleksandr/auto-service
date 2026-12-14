'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { PageLoader } from './page-loader';

const pendingTimeoutMs = 20_000;

export function NavigationLoader() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const locationKey = `${pathname}?${searchParams.toString()}`;
  const [pending, setPending] = useState(false);
  const [prevLocation, setPrevLocation] = useState(locationKey);
  const timerRef = useRef<number | null>(null);

  if (prevLocation !== locationKey) {
    setPrevLocation(locationKey);
    if (pending) setPending(false);
  }

  useEffect(() => {
    if (!pending && timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, [pending]);

  useEffect(() => {
    function startNavigation() {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      setPending(true);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        setPending(false);
      }, pendingTimeoutMs);
    }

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

      let destination: URL;
      try {
        destination = new URL(link.href, window.location.href);
      } catch {
        return;
      }
      if (destination.origin !== window.location.origin) return;
      if (destination.pathname.startsWith('/api/')) return;
      if (destination.pathname === window.location.pathname && destination.search === window.location.search) return;

      startNavigation();
    }

    function handleSubmit(event: SubmitEvent) {
      if (event.defaultPrevented) return;
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      if ((form.method || 'get').toLowerCase() !== 'get') return;
      if (form.target && form.target !== '_self') return;

      let destination: URL;
      try {
        destination = new URL(form.action || window.location.href, window.location.href);
      } catch {
        return;
      }
      if (destination.origin !== window.location.origin || destination.pathname.startsWith('/api/')) return;

      const params = new URLSearchParams();
      for (const [key, value] of new FormData(form).entries()) {
        if (typeof value === 'string') params.append(key, value);
      }
      const nextSearch = params.toString() ? `?${params.toString()}` : '';
      if (destination.pathname === window.location.pathname && nextSearch === window.location.search) return;

      startNavigation();
    }

    function handlePageShow(event: PageTransitionEvent) {
      if (event.persisted) setPending(false);
    }

    document.addEventListener('click', handleClick, true);
    document.addEventListener('submit', handleSubmit, true);
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      document.removeEventListener('click', handleClick, true);
      document.removeEventListener('submit', handleSubmit, true);
      window.removeEventListener('pageshow', handlePageShow);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  if (!pending) return null;
  return <PageLoader overlay />;
}
