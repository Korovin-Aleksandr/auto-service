'use client';

export function GarageLoadError({ reset }: { reset: () => void }) {
  return <section className="route-error">
    <h2>Не удалось загрузить гараж</h2>
    <button type="button" onClick={reset}>Повторить попытку</button>
  </section>;
}
