'use client';

import { usePathname } from 'next/navigation';

const reservedGarageSegments = new Set(['new', 'journal', 'fuel', 'statistics']);

function isAutoOverviewPath(pathname: string) {
  const segments = pathname.split('/').filter(Boolean);
  return segments.length === 2 && segments[0] === 'garage' && !reservedGarageSegments.has(segments[1]);
}

export function ViewportLock() {
  const pathname = usePathname();
  if (!isAutoOverviewPath(pathname)) return null;
  return <span data-viewport-lock="true" aria-hidden="true" hidden />;
}
