'use client';

import { useEffect } from 'react';

import { stopNavigationLoading } from '@/shared/lib/loading';

export default function AppError({ reset }: { reset: () => void }) {
  useEffect(() => {
    stopNavigationLoading();
  }, []);

  return (
    <main className="route-error-page">
      <section className="route-error">
        <h2>Произошла ошибка</h2>
        <p>Не удалось загрузить страницу. Попробуйте повторить попытку.</p>
        <button type="button" onClick={reset}>Повторить попытку</button>
      </section>
    </main>
  );
}
