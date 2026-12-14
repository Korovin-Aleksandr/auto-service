import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';

import type { OwnedAuto } from '@/entities/auto';
import { formatCalendarDate } from '@/shared/lib/calendar-date';

import styles from './history-navigation.module.css';

type HistoryAutoProps = {
  auto: OwnedAuto;
  periods: OwnedAuto[];
  href: (autoId: string, ownershipId: string) => string;
};

export { AutoSwitcher } from './auto-switcher';

export function HistoryAuto({ auto, periods, href }: HistoryAutoProps) {
  return <div className={styles.context}>
    <strong>{auto.nickname || auto.brand + ' ' + auto.model}</strong>
    {auto.endedAt && <span className={styles.archive}>Архив · до {formatCalendarDate(auto.endedAt)}</span>}
    {periods.length > 1 && <details>
      <summary>Период владения</summary>
      <ul className={styles.periods}>
        {periods.map((period) => <li key={period.ownershipId}>
          <Link href={href(period.id, period.ownershipId)} aria-current={period.ownershipId === auto.ownershipId ? 'page' : undefined}>
            {formatCalendarDate(period.startedAt)} — {period.endedAt ? formatCalendarDate(period.endedAt) : 'сейчас'}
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
    {page > 1 && <Link className={styles.pageLink} href={href(page - 1)}>
      <ChevronLeft size={17} aria-hidden="true" /> Назад
    </Link>}
    {hasNext && <Link className={styles.pageLink} href={href(page + 1)}>
      Далее <ChevronRight size={17} aria-hidden="true" />
    </Link>}
  </nav>;
}
