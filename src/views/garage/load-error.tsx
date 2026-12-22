'use client';

import { useEffect } from 'react';

import { stopNavigationLoading } from '@/shared/lib/loading';

export function GarageLoadError({ reset }: { reset: () => void }) {
  useEffect(() => {
    stopNavigationLoading();
  }, []);

  return <section className="route-error">
    <h2>Не удалось загрузить гараж</h2>
    <button type="button" onClick={reset}>Повторить попытку</button>
  </section>;
}
