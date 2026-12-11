import Link from 'next/link';

export default function RootNotFound() {
  return (
    <main className="route-error-page">
      <section className="route-error">
        <h2>Страница не найдена</h2>
        <p>Проверьте адрес или вернитесь в гараж.</p>
        <Link href="/garage">Перейти в гараж</Link>
      </section>
    </main>
  );
}
