'use client';

import { ChartNoAxesColumnIncreasing, CarFront, NotebookText, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';

import { statisticsUrl } from '@/entities/analytics';
import { autoUrl, type ActiveAutoTarget } from '@/entities/auto';
import { eventUrl } from '@/entities/auto-event';
import { localHref, withQueryParam } from '@/shared/lib/local-href';
import { ScreenHeader } from '@/shared/ui/screen-header';

import { AddRecord } from './add-record';
import styles from './private-shell.module.css';

function usePrivateLocation(activeAutos: ActiveAutoTarget[]) {
  const pathname = usePathname();
  const search = useSearchParams();
  const [, section, autoId, screen, record] = pathname.split('/');
  const isJournal = section === 'garage' && screen === 'journal';
  const isMileage = section === 'garage' && screen === 'mileage';
  const isExpenses = section === 'garage' && screen === 'expenses';
  const isFuel = section === 'garage' && screen === 'fuel';
  const isStatistics = section === 'garage' && (screen === 'statistics' || autoId === 'statistics');
  const ownershipId = search.get('ownershipId');
  const query = ownershipId ? '?' + new URLSearchParams({ ownershipId }) : '';
  const autoHref = section === 'garage' && autoId && !['new', 'journal', 'fuel', 'statistics'].includes(autoId)
    ? '/garage/' + autoId
    : undefined;
  const currentTarget = autoHref
    ? activeAutos.find((auto) => auto.id === autoId.toLowerCase() && (!ownershipId || auto.ownershipId === ownershipId.toLowerCase()))
    : undefined;
  const queryEditor = Boolean(currentTarget) && (isMileage || isExpenses || isFuel);
  const creating = isJournal ? record === 'new' : queryEditor && search.get('new') === '1';
  const editing = isJournal ? Boolean(record && !creating && search.get('edit') === '1')
    : queryEditor && search.has('edit');

  return {
    pathname, search, query, autoHref, autoId, ownershipId, isJournal, isMileage, isExpenses,
    isFuel, isStatistics, screen, creating, editing, record, currentTarget,
  };
}

export function PrivateHeader({ activeAutos }: { activeAutos: ActiveAutoTarget[] }) {
  const { pathname, search, query, autoHref, autoId, ownershipId, isJournal, isMileage, isExpenses, isFuel, isStatistics, screen, creating, editing, record } = usePrivateLocation(activeAutos);
  if (
    pathname === '/profile'
    || pathname === '/profile/settings'
    || (autoHref && (autoHref === pathname || (isJournal && !record) || isStatistics || screen === 'achievements'))
  ) {
    return null;
  }
  const returnTo = localHref(search.get('returnTo'));
  if (isJournal && autoHref) {
    const journal = autoHref + '/journal';
    const title = creating ? 'Новая запись' : editing ? 'Редактировать запись' : 'Запись журнала';
    const back = creating ? returnTo ?? autoHref + query
      : editing ? withQueryParam(pathname + query, 'returnTo', returnTo)
      : returnTo ?? journal + query;
    return <ScreenHeader title={title} backHref={back} wide={!creating && !editing} />;
  }
  if (isMileage && autoHref) {
    const title = creating ? 'Новое показание' : editing ? 'Редактировать показание' : 'Пробег';
    const back = returnTo ?? statisticsUrl(autoId, ownershipId ?? undefined, { tab: 'mileage', period: 'all' });
    return <ScreenHeader title={title} backHref={back} wide={!creating && !editing} />;
  }
  if ((isExpenses || isFuel) && autoHref) {
    const fuelDetails = isFuel && search.has('recordId');
    const titles = isFuel ? ['Заправка', 'Новая заправка', 'Редактировать заправку'] : ['Расход', 'Новый расход', 'Редактировать расход'];
    const title = editing ? titles[2] : creating ? titles[1] : titles[0];
    const tab = isFuel ? 'fuel' : 'expenses';
    const fallback = creating ? autoHref + query
      : statisticsUrl(autoId, ownershipId ?? undefined, { tab, period: isFuel ? 'all' : undefined });
    const detailsQuery = new URLSearchParams(search.toString());
    detailsQuery.delete('edit');
    detailsQuery.delete('result');
    const back = editing && fuelDetails ? `${pathname}?${detailsQuery}` : returnTo ?? fallback;
    return <ScreenHeader title={title} backHref={back} wide={!creating && !editing} />;
  }
  const isAdmin = pathname.startsWith('/admin');
  const isAdminAuto = pathname.startsWith('/admin/autos/');
  const title = pathname.startsWith('/garage') ? 'Мой гараж'
    : isAdminAuto ? 'Карточка авто (админ)' : isAdmin ? 'Админ-панель' : 'Личный кабинет';
  const hasPageTitle = pathname.startsWith('/garage/') || isAdmin;
  const backHref = pathname === '/garage/new' ? '/garage?list=1'
    : isAdminAuto ? '/admin' : undefined;
  return (
    <ScreenHeader
      title={title}
      titleAs={hasPageTitle ? 'p' : 'h1'}
      backHref={backHref}
      mark={!backHref && pathname !== '/garage'}
      wide
      full={isAdmin}
    />
  );
}

export function PrivateTabs({ activeAutos }: { activeAutos: ActiveAutoTarget[] }) {
  const { pathname, search, query, autoHref, autoId, ownershipId, isJournal, isStatistics, currentTarget } = usePrivateLocation(activeAutos);
  const primary = activeAutos.find((auto) => auto.isPrimary);
  const target = currentTarget ?? activeAutos[0];
  const garageHref = primary ? autoUrl(primary.id, primary.ownershipId) : '/garage';
  const journalHref = autoHref ? autoHref + '/journal' + query
    : target ? eventUrl(target.id, target.ownershipId) : '/garage/journal';
  const statsHref = autoHref ? statisticsUrl(autoId, ownershipId ?? undefined)
    : target ? statisticsUrl(target.id, target.ownershipId) : '/garage/statistics';
  const source = search.size ? pathname + '?' + search.toString() : pathname;
  const onJournal = isJournal || pathname === '/garage/journal';
  const onPrimaryGarage = Boolean(
    primary && pathname === '/garage/' + primary.id && (!ownershipId || ownershipId === primary.ownershipId),
  );

  return <nav className={styles.tabs} aria-label="Личный кабинет">
    <Link href={garageHref} className={styles.tab} aria-current={
      pathname === '/garage' || onPrimaryGarage ? 'page'
        : !onJournal && !isStatistics && pathname.startsWith('/garage/') ? 'location' : undefined}>
      <CarFront size={21} aria-hidden="true" />Гараж
    </Link>
    <Link href={journalHref} className={styles.tab} aria-current={
      onJournal ? (pathname === journalHref.split('?')[0] ? 'page' : 'location') : undefined}>
      <NotebookText size={21} aria-hidden="true" />Журнал
    </Link>
    <AddRecord target={target} returnTo={source} />
    <Link href={statsHref} className={styles.tab} aria-current={isStatistics ? 'page' : undefined}>
      <ChartNoAxesColumnIncreasing size={21} aria-hidden="true" />Статистика
    </Link>
    <Link href="/profile" className={styles.tab}
      aria-current={pathname === '/profile' ? 'page' : pathname.startsWith('/profile/') ? 'location' : undefined}>
      <UserRound size={21} aria-hidden="true" />Профиль
    </Link>
  </nav>;
}
