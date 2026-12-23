import { AlertTriangle, CalendarDays, ChevronRight, Coins, Fuel } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { statisticsUrl, type StatisticsFilters, type StatisticsHistory } from '@/entities/analytics';
import type { OwnedAuto } from '@/entities/auto';
import { eventUrl } from '@/entities/auto-event';
import { expenseCategoryNames, expensesUrl } from '@/entities/expense';
import { formatFuelConsumption, fuelUrl } from '@/entities/fuel';
import { mileageSources, mileageUrl, type MileageReading } from '@/entities/mileage';
import { formatCalendarDate } from '@/shared/lib/calendar-date';
import { withQueryParam } from '@/shared/lib/local-href';
import { formatRubles } from '@/shared/lib/ruble-amount';
import { HistoryPagination } from '@/widgets/history-navigation';

import styles from './statistics.module.css';

const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 });

type RowProps = {
  href?: string;
  icon: ReactNode;
  date: string;
  authorName?: string;
  value: string;
  children?: ReactNode;
};

function HistoryRow({ href, icon, date, authorName, value, children }: RowProps) {
  const details = <>
    <span className={styles.historyIcon}>{icon}</span>
    <div className={styles.historyText}>
      {children}
      <time dateTime={date}>{authorName ? authorName + ' · ' : ''}{formatCalendarDate(date)}</time>
    </div>
    <strong>{value}</strong>
    {href && <ChevronRight className={styles.historyArrow} size={16} aria-hidden="true" />}
  </>;
  return <li>{href ? <Link className={styles.historyRow} href={href}>{details}</Link>
    : <div className={styles.historyRow}>{details}</div>}</li>;
}

function mileageDestination(auto: OwnedAuto, reading: MileageReading) {
  const { id, ownershipId } = auto;
  if (reading.eventId) return eventUrl(id, ownershipId, '/' + reading.eventId);
  if (reading.fuelRecordId) return fuelUrl(id, ownershipId, { recordId: reading.fuelRecordId });
  if (reading.source === 'manual' && auto.status === 'active' && reading.canEdit !== false) {
    return withQueryParam(mileageUrl(id, ownershipId), 'edit', reading.id);
  }
}

function historyRows(auto: OwnedAuto, history: StatisticsHistory, returnTo: string) {
  const href = (destination?: string) => destination && withQueryParam(destination, 'returnTo', returnTo);
  if (history.tab === 'expenses') return history.expenses.map((record) => <HistoryRow key={record.id}
    href={href(record.sourceUrl ?? expensesUrl(auto.id, auto.ownershipId, { edit: record.id }))}
    icon={<Coins size={18} aria-hidden="true" />} date={record.expenseDate}
    authorName={auto.hasCoauthors ? record.authorName : undefined} value={formatRubles(record.amount)}>
    <b>{record.title}</b><small>{expenseCategoryNames[record.categoryId]}</small>
  </HistoryRow>);
  if (history.tab === 'mileage') return history.readings.map((reading) => <HistoryRow key={reading.id}
    href={href(mileageDestination(auto, reading))} icon={<CalendarDays size={18} aria-hidden="true" />}
    date={reading.recordedAt} authorName={auto.hasCoauthors ? reading.authorName : undefined}
    value={number.format(reading.mileage) + ' км'}>
    <b>{mileageSources[reading.source]}</b>
    {reading.lowerThanPrevious && <small className={styles.readingWarning}>
      <AlertTriangle size={14} aria-hidden="true" /> Ниже предыдущего показания
    </small>}
    {reading.note && <small>{reading.note}</small>}
  </HistoryRow>);
  return history.refuelings.map((record) => <HistoryRow key={record.id}
    href={href(fuelUrl(auto.id, auto.ownershipId, { recordId: record.id }))} icon={<Fuel size={18} aria-hidden="true" />}
    date={record.date} authorName={auto.hasCoauthors ? record.authorName : undefined}
    value={number.format(Number(record.liters)) + ' л · ' + formatRubles(record.amount)}>
    <b>{record.consumptionPer100Km === null ? 'Расход не рассчитан' : formatFuelConsumption(record.consumptionPer100Km)}</b>
  </HistoryRow>);
}

const titles = { expenses: 'История расходов', mileage: 'История пробега', fuel: 'История заправок' } as const;

type StatisticsHistoryProps = {
  auto: OwnedAuto;
  filters: StatisticsFilters;
  history: StatisticsHistory;
};

export function StatisticsHistoryList({ auto, filters, history }: StatisticsHistoryProps) {
  const href = (page: number) => statisticsUrl(auto.id, auto.ownershipId, { ...filters, page: page > 1 ? page : undefined });
  const returnTo = href(filters.page) + '#history';
  const rows = historyRows(auto, history, returnTo);

  return <section className={styles.panel} id="history">
    <div className={styles.heading}>
      <h2>{titles[history.tab]}</h2>
    </div>
    {rows.length ? <ul className={styles.history}>{rows}</ul> : (
      <div className={styles.emptyState}>
        <p className={styles.muted}>
          {filters.page === 1
            ? 'За выбранный период записей нет. Попробуйте расширить диапазон дат или добавить запись.'
            : 'На этой странице записей нет.'}
        </p>
        {filters.page > 1 && <Link className={styles.emptyLink} href={href(1)}>Вернуться на первую страницу</Link>}
      </div>
    )}
    <HistoryPagination page={filters.page} hasNext={history.hasNext} href={(page) => href(page) + '#history'} />
  </section>;
}
