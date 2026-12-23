import { CarFront, ChevronRight, Coins, Ellipsis, Filter, Fuel, SlidersHorizontal, Wrench } from 'lucide-react';
import Form from 'next/form';
import Link from 'next/link';

import type { ActiveAutoTarget, OwnedAuto } from '@/entities/auto';
import { eventCategories, eventUrl, type JournalEntry, type JournalFilters } from '@/entities/auto-event';
import { expensesUrl } from '@/entities/expense';
import { fuelUrl } from '@/entities/fuel';
import { withQueryParam } from '@/shared/lib/local-href';
import { formatRubles } from '@/shared/lib/ruble-amount';
import { Modal } from '@/shared/ui/modal';
import { ScreenHeader } from '@/shared/ui/screen-header';
import { AutoSwitcher, HistoryAuto, HistoryPagination } from '@/widgets/history-navigation';

import { formatMileage, formatMonth, formatShortDate } from './history-parts';
import styles from './history.module.css';

const chips = [
  { id: undefined, label: 'Все' },
  { id: 'maintenance', label: 'ТО' },
  { id: 'repair', label: 'Ремонт' },
  { id: 'fuel', label: 'Заправка' },
  { id: 'expenses', label: 'Расходы' },
  { id: 'tuning', label: 'Тюнинг' },
  { id: 'more', label: 'Прочее' },
] as const;

const icons = { maintenance: Wrench, repair: CarFront, tuning: SlidersHorizontal };

type JournalScreenProps = {
  auto: OwnedAuto;
  periods: OwnedAuto[];
  activeAutos?: ActiveAutoTarget[];
  entries: JournalEntry[];
  filters: JournalFilters;
  hasNext: boolean;
  filterError: boolean;
};

function journalHref(auto: OwnedAuto, filters: JournalFilters) {
  const search = new URLSearchParams({ ownershipId: auto.ownershipId });
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '' && !(key === 'page' && value === 1)) search.set(key, String(value));
  }
  return `/garage/${auto.id}/journal?${search}`;
}

function JournalFilters({ auto, filters }: Pick<JournalScreenProps, 'auto' | 'filters'>) {
  return <Modal title="Фильтры журнала" trigger={<Filter size={22} aria-hidden="true" />}>
    <Form className={styles.filters} action={`/garage/${auto.id}/journal`} key={journalHref(auto, filters)}>
      <input type="hidden" name="ownershipId" value={auto.ownershipId} />
      <label className={styles.full}>Поиск
        <input name="q" type="search" defaultValue={filters.q} maxLength={150} placeholder="По названию или описанию" />
      </label>
      <label className={styles.full}>Категория
        <select name="category" defaultValue={filters.category ?? ''}>
          <option value="">Все категории</option>
          <option value="fuel">Заправки</option>
          <option value="expenses">Расходы</option>
          <option value="more">Все прочие события</option>
          {Object.entries(eventCategories).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <label>Дата с <input name="from" type="date" defaultValue={filters.from} /></label>
      <label>Дата по <input name="to" type="date" defaultValue={filters.to} /></label>
      <label>Пробег от, км <input name="minMileage" inputMode="numeric" pattern="[0-9]{1,7}" defaultValue={filters.minMileage} /></label>
      <label>Пробег до, км <input name="maxMileage" inputMode="numeric" pattern="[0-9]{1,7}" defaultValue={filters.maxMileage} /></label>
      <div className={styles.full}>
        <button type="submit" className={styles.primary}>Применить</button>
        <Link href={eventUrl(auto.id, auto.ownershipId)} className={styles.secondary}>Сбросить</Link>
      </div>
    </Form>
  </Modal>;
}

function rowDestination(entry: JournalEntry, { id, ownershipId }: OwnedAuto) {
  if (entry.kind === 'fuel') return { href: fuelUrl(id, ownershipId, { recordId: entry.id }), icon: Fuel, tone: 'fuel' };
  if (entry.kind === 'expense') return { href: expensesUrl(id, ownershipId, { edit: entry.id }), icon: Coins, tone: 'expense' };
  const icon = entry.categoryId && entry.categoryId in icons ? icons[entry.categoryId as keyof typeof icons] : Ellipsis;
  return { href: eventUrl(id, ownershipId, '/' + entry.id), icon, tone: entry.categoryId ?? undefined };
}

function JournalRow({ entry, auto, returnTo }: { entry: JournalEntry; auto: OwnedAuto; returnTo: string }) {
  const { href, icon: Icon, tone } = rowDestination(entry, auto);
  return <li>
    <Link href={withQueryParam(href, 'returnTo', returnTo)} className={styles.row}>
      <span className={styles.icon} data-category={tone}><Icon size={20} aria-hidden="true" /></span>
      <span className={styles.rowBody}>
        <strong>{entry.title}</strong>
        <span className={styles.muted}>
          {auto.hasCoauthors && entry.authorName ? entry.authorName + ' · ' : ''}
          <time dateTime={entry.date}>{formatShortDate(entry.date)}</time>
          {entry.mileage !== null && ' · ' + formatMileage(entry.mileage)}
          {entry.historical && ' · До начала владения'}
        </span>
      </span>
      {entry.amount === null
        ? <ChevronRight size={17} className={styles.muted} aria-hidden="true" />
        : <strong className={styles.workCost}>{formatRubles(entry.amount)}</strong>}
    </Link>
  </li>;
}

export function JournalScreen({ auto, periods, activeAutos = [], entries, filters, hasNext, filterError }: JournalScreenProps) {
  const groups = new Map<string, JournalEntry[]>();
  for (const entry of entries) {
    const key = entry.date.slice(0, 7);
    const group = groups.get(key);
    if (group) group.push(entry);
    else groups.set(key, [entry]);
  }
  const filtered = Object.entries(filters).some(([key, value]) => key !== 'page' && value !== undefined && value !== '');
  const returnTo = journalHref(auto, filters);
  const activeChip = chips.some(({ id }) => id === filters.category) ? filters.category : 'more';
  const autoLabel = auto.nickname || `${auto.brand} ${auto.model}`;

  return <>
    <ScreenHeader
      title="Журнал"
      mark={false}
      wide
      titleContent={
        <AutoSwitcher
          currentId={auto.id}
          currentOwnershipId={auto.ownershipId}
          currentLabel={autoLabel}
          isArchived={auto.status === 'ended'}
          options={activeAutos.map((target) => ({
            ...target,
            href: journalHref({ ...auto, id: target.id, ownershipId: target.ownershipId }, { ...filters, page: 1 }),
          }))}
        />
      }
      action={<JournalFilters auto={auto} filters={filters} />}
    />
    <div className={styles.screen}>
      {(periods.length > 1 || auto.endedAt) && (
        <HistoryAuto auto={auto} periods={periods} href={(id, ownershipId) => journalHref({ ...auto, id, ownershipId }, { ...filters, page: 1 })} />
      )}
      <nav className={styles.chips} aria-label="Фильтр по категории">
        {chips.map(({ id, label }) => <Link key={label} href={journalHref(auto, { ...filters, category: id, page: 1 })}
          aria-current={activeChip === id ? 'page' : undefined}>
          {label}
        </Link>)}
      </nav>
      {filterError && <p className={styles.warning} role="alert">Проверьте категории, даты и пробег в фильтрах.</p>}
      {entries.length ? [...groups].map(([key, group]) => {
        const monthSum = group.reduce((sum, entry) => sum + (entry.amount ?? 0), 0);
        return (
          <section key={key} className={styles.group}>
            <div className={styles.groupHead}>
              <h2>{formatMonth(key)}</h2>
              {monthSum > 0 && <span className={styles.groupSum}>{formatRubles(monthSum)}</span>}
            </div>
            <ul className={styles.rows}>{group.map((entry) => <JournalRow key={entry.kind + ':' + entry.id} entry={entry} auto={auto} returnTo={returnTo} />)}</ul>
          </section>
        );
      }) : <section className={styles.panel}>
        <h2>{filtered || filters.page > 1 ? 'Записи не найдены' : 'Журнал пока пуст'}</h2>
        <p className={styles.muted}>
          {filtered || filters.page > 1
            ? 'Попробуйте изменить параметры поиска или сбросить фильтры.'
            : auto.status === 'active'
              ? 'Добавьте первую заправку, ТО, ремонт или расход — вся история автомобиля соберётся здесь.'
              : 'За этот завершённый период владения записей не было.'}
        </p>
        {(filtered || filters.page > 1) ? (
          <Link href={eventUrl(auto.id, auto.ownershipId)} className={styles.secondary}>
            Сбросить фильтры
          </Link>
        ) : auto.status === 'active' ? (
          <div className={styles.toolbar}>
            <Link href={withQueryParam(eventUrl(auto.id, auto.ownershipId, '/new'), 'returnTo', returnTo)} className={styles.primary}>
              Добавить событие
            </Link>
            <Link href={withQueryParam(fuelUrl(auto.id, auto.ownershipId, { new: 1 }), 'returnTo', returnTo)} className={styles.secondary}>
              Добавить заправку
            </Link>
          </div>
        ) : null}
      </section>}
      <HistoryPagination page={filters.page} hasNext={hasNext} href={(page) => journalHref(auto, { ...filters, page })} />
    </div>
  </>;
}
