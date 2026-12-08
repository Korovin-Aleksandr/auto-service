import Link from 'next/link';

export default function ExpenseNotFound() {
  return <section className="route-error">
    <h2>Расход не найден</h2>
    <Link href="/garage">Вернуться в гараж</Link>
  </section>;
}
