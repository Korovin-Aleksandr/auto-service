'use client';

export default function AppError({ reset }: { reset: () => void }) {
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
