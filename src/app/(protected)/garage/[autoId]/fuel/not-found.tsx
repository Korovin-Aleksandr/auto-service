import Link from 'next/link';

export default function FuelNotFound() {
  return <section className="route-error">
    <h2>Заправка не найдена</h2>
    <Link href="/garage/fuel">Перейти к заправкам</Link>
  </section>;
}
