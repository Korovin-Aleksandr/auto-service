import { ChevronRight, Filter, Plus, SlidersHorizontal, Wrench, CarFront, Ellipsis } from 'lucide-react';
import Link from 'next/link';

import type { OwnedAuto } from '@/entities/auto';
import { eventCategories, eventUrl, type EventFilters, type EventSummary } from '@/entities/auto-event';
import { formatRubles } from '@/shared/lib/ruble-amount';

import { HistoryAuto, HistoryPagination, formatMileage, formatMonth, formatShortDate } from './history-parts';
import styles from './history.module.css';

const chips = [
  { id: undefined, label: 'Все' },
  { id: 'maintenance', label: 'ТО' },
  { id: 'repair', label: 'Ремонт' },
  { id: 'tuning', label: 'Тюнинг' },
  { id: 'more', label: 'Прочее' },
] as const;

const icons = { maintenance: Wrench, repair: CarFront, tuning: SlidersHorizontal };

type JournalScreenProps = {
  auto: OwnedAuto;
  periods: OwnedAuto[];
  events: EventSummary[];
  filters: EventFilters;
  hasNext: boolean;
  filterError: boolean;
};

function journalHref(auto: OwnedAuto, filters: EventFilters) {
  const [path, query] = eventUrl(auto.id, auto.ownershipId).split('?');
  const search = new URLSearchParams(query);
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '' && !(key === 'page' && value === 1)) search.set(key, String(value));
  }
  return path + '?' + search.toString();
}

function JournalFilters({ auto, filters, filterError }: Pick<JournalScreenProps, 'auto' | 'filters' | 'filterError'>) {
  const externalCategory = filters.category && !chips.some(({ id }) => id === filters.category);
  const expanded = Boolean(filterError || externalCategory || filters.from || filters.to || filters.q
    || filters.minMileage !== undefined || filters.maxMileage !== undefined);
  return <>
    <nav className={styles.chips} aria-label="Фильтр по категории">
      {chips.map(({ id, label }) => <Link key={label} href={journalHref(auto, { ...filters, category: id, page: 1 })}
        aria-current={filters.category === id || (id === 'more' && externalCategory) ? 'page' : undefined}>
        {label}
      </Link>)}
    </nav>
    <details className={styles.filter} open={expanded || undefined}>
      <summary><Filter size={17} aria-hidden="true" /> Фильтры и поиск</summary>
      <form className={styles.filters} method="get" action={`/garage/${auto.id}/journal`}>
        <input type="hidden" name="ownershipId" value={auto.ownershipId} />
        <label className={styles.full}>Поиск
          <input name="q" type="search" defaultValue={filters.q} maxLength={150} placeholder="По названию или описанию" />
        </label>
        <label className={styles.full}>Категория
          <select name="category" defaultValue={filters.category ?? ''}>
            <option value="">Все категории</option>
            <option value="more">Все прочие категории</option>
            {Object.entries(eventCategories).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label>Дата с <input name="from" type="date" defaultValue={filters.from} /></label>
        <label>Дата по <input name="to" type="date" defaultValue={filters.to} /></label>
        <label>Пробег от, км <input name="minMileage" inputMode="numeric" pattern="[0-9]{1,7}" defaultValue={filters.minMileage} /></label>
        <label>Пробег до, км <input name="maxMileage" inputMode="numeric" pattern="[0-9]{1,7}" defaultValue={filters.maxMileage} /></label>
        <div className={styles.full}>
          <button type="submit" className={styles.secondary}>Применить</button>
          <Link href={eventUrl(auto.id, auto.ownershipId)} className={styles.secondary}>Сбросить</Link>
        </div>
      </form>
    </details>
  </>;
}

function JournalRow({ event, auto }: { event: EventSummary; auto: OwnedAuto }) {
  const Icon = event.categoryId in icons ? icons[event.categoryId as keyof typeof icons] : Ellipsis;
  return <li>
    <Link href={eventUrl(auto.id, auto.ownershipId, '/' + event.id)} className={styles.row}>
      <span className={styles.icon} data-category={event.categoryId}><Icon size={20} aria-hidden="true" /></span>
      <span className={styles.rowBody}>
        <strong>{event.title}</strong>
        <span className={styles.muted}>
          <time dateTime={event.eventDate}>{formatShortDate(event.eventDate)}</time>
          {event.mileage !== null && ' · ' + formatMileage(event.mileage)}
          {event.historical && ' · До начала владения'}
        </span>
      </span>
      {event.workCost === null
        ? <ChevronRight size={17} className={styles.muted} aria-hidden="true" />
        : <strong className={styles.workCost}>{formatRubles(event.workCost)}</strong>}
    </Link>
  </li>;
}

export function JournalScreen({ auto, periods, events, filters, hasNext, filterError }: JournalScreenProps) {
  const groups = new Map<string, EventSummary[]>();
  for (const event of events) {
    const key = event.eventDate.slice(0, 7);
    const group = groups.get(key);
    if (group) group.push(event);
    else groups.set(key, [event]);
  }
  const filtered = Object.entries(filters).some(([key, value]) => key !== 'page' && value !== undefined && value !== '');

  return <div className={styles.screen}>
    <div className={styles.toolbar}>
      <HistoryAuto auto={auto} periods={periods} mode="journal" />
      {auto.status === 'active' && <Link className={styles.primary} href={eventUrl(auto.id, auto.ownershipId, '/new')}>
        <Plus size={19} aria-hidden="true" /> Новая запись
      </Link>}
    </div>
    <JournalFilters {...{ auto, filters, filterError }} />
    {filterError && <p className={styles.warning} role="alert">Проверьте диапазоны дат и пробега в фильтрах.</p>}
    {events.length ? [...groups].map(([key, group]) => <section key={key} className={styles.group}>
      <h2>{formatMonth(key)}</h2>
      <ul className={styles.rows}>{group.map((event) => <JournalRow key={event.id} event={event} auto={auto} />)}</ul>
    </section>) : <section className={styles.panel}>
      <h2>{filtered || filters.page > 1 ? 'Записи не найдены' : 'Журнал пока пуст'}</h2>
      <p className={styles.muted}>{filtered ? 'Измените фильтры, чтобы увидеть больше записей.'
        : auto.status === 'active' && filters.page === 1 ? 'Добавьте работы, ремонт или другое событие.' : 'Записей на этой странице нет.'}</p>
    </section>}
    <HistoryPagination page={filters.page} hasNext={hasNext} href={(page) => journalHref(auto, { ...filters, page })} />
  </div>;
}
