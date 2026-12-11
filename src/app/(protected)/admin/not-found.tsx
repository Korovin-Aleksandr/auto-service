import Link from 'next/link';

export default function AdminNotFound() {
  return (
    <section className="route-error">
      <h2>Страница недоступна</h2>
      <p>Раздел доступен только администратору.</p>
      <Link href="/garage">Вернуться в гараж</Link>
    </section>
  );
}
