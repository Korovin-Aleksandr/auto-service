'use client';

export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="ru">
      <body>
        <main className="route-error-page">
          <section className="route-error">
            <h2>Произошла непредвиденная ошибка</h2>
            <p>Перезагрузите страницу или повторите попытку чуть позже.</p>
            <button type="button" onClick={reset}>Повторить попытку</button>
          </section>
        </main>
      </body>
    </html>
  );
}
