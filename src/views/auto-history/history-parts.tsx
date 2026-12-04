import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';

import type { OwnedAuto } from '@/entities/auto';
import { eventUrl } from '@/entities/auto-event';
import { mileageUrl } from '@/entities/mileage';

import styles from './history.module.css';

const date = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const shortDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const month = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const timestamp = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Moscow' });
const number = new Intl.NumberFormat('ru-RU');

export function formatDate(value: string) {
  return date.format(new Date(value + 'T12:00:00Z'));
}

export function formatShortDate(value: string) {
  return shortDate.format(new Date(value + 'T12:00:00Z'));
}

export function formatMonth(value: string) {
  return month.format(new Date(value + '-01T12:00:00Z')).replace(/ г\.$/, '');
}

export function formatTimestamp(value: string) {
  return timestamp.format(new Date(value));
}

export function formatMileage(value: number) {
  return number.format(value) + ' км';
}

type HistoryAutoProps = {
  auto: OwnedAuto;
  periods: OwnedAuto[];
  mode: 'journal' | 'mileage';
};

export function HistoryAuto({ auto, periods, mode }: HistoryAutoProps) {
  const title = auto.nickname || auto.brand + ' ' + auto.model;
  const url = mode === 'journal' ? eventUrl : mileageUrl;
  return <div className={styles.context}>
    <strong>{title}</strong>
    {auto.endedAt && <span className={styles.archive}>Архив · до {formatDate(auto.endedAt)}</span>}
    {periods.length > 1 && <details>
      <summary>Период владения</summary>
      <ul className={styles.periods}>
        {periods.map((period) => <li key={period.ownershipId}>
          <Link href={url(period.id, period.ownershipId)} aria-current={period.ownershipId === auto.ownershipId ? 'page' : undefined}>
            {formatDate(period.startedAt)} — {period.endedAt ? formatDate(period.endedAt) : 'сейчас'}
          </Link>
        </li>)}
      </ul>
    </details>}
  </div>;
}

type HistoryPaginationProps = {
  page: number;
  hasNext: boolean;
  href: (page: number) => string;
};

export function HistoryPagination({ page, hasNext, href }: HistoryPaginationProps) {
  if (page === 1 && !hasNext) return null;
  return <nav className={styles.pagination} aria-label="Страницы истории">
    {page > 1 && <Link className={styles.secondary} href={href(page - 1)}>
      <ChevronLeft size={17} aria-hidden="true" /> Назад
    </Link>}
    {hasNext && <Link className={styles.secondary} href={href(page + 1)}>
      Далее <ChevronRight size={17} aria-hidden="true" />
    </Link>}
  </nav>;
}

export function HistoryNotFound() {
  return <section className={styles.panel}>
    <h2>Запись не найдена</h2>
    <Link className={styles.secondary} href="/garage">Вернуться в гараж</Link>
  </section>;
}
