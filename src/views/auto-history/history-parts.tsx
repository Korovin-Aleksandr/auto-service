import Link from 'next/link';

import styles from './history.module.css';

export { formatCalendarDate as formatDate, formatMoscowTimestamp as formatTimestamp } from '@/shared/lib/calendar-date';

const shortDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const month = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const number = new Intl.NumberFormat('ru-RU');

export function formatShortDate(value: string) {
  return shortDate.format(new Date(value + 'T12:00:00Z'));
}

export function formatMonth(value: string) {
  return month.format(new Date(value + '-01T12:00:00Z')).replace(/ г\.$/, '');
}

export function formatMileage(value: number) {
  return number.format(value) + ' км';
}

export function HistoryNotFound() {
  return <section className={styles.panel}>
    <h2>Запись не найдена</h2>
    <Link className={styles.secondary} href="/garage">Вернуться в гараж</Link>
  </section>;
}
