'use client';

import { CarFront, Fuel, NotebookText, Plus, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';

import type { ActiveAutoTarget } from '@/entities/auto';
import { eventUrl } from '@/entities/auto-event';
import { ScreenHeader } from '@/shared/ui/screen-header';

import styles from './private-shell.module.css';

function usePrivateLocation() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [, section, autoId, screen, record] = pathname.split('/');
  const isJournal = section === 'garage' && screen === 'journal';
  const isMileage = section === 'garage' && screen === 'mileage';
  const ownershipId = search.get('ownershipId');
  const query = ownershipId ? '?' + new URLSearchParams({ ownershipId }) : '';
  const editing = isJournal && record ? search.get('edit') === '1' : isMileage && search.has('edit');
  const creating = isJournal ? record === 'new' : isMileage && search.get('new') === '1';
  const autoHref = section === 'garage' && autoId && !['new', 'journal'].includes(autoId)
    ? '/garage/' + autoId
    : undefined;

  return { pathname, query, autoHref, autoId, ownershipId, isJournal, isMileage, creating, editing, record };
}

export function PrivateHeader() {
  const { pathname, query, autoHref, isJournal, isMileage, creating, editing, record } = usePrivateLocation();
  if (isJournal && autoHref) {
    const journal = autoHref + '/journal';
    const title = creating ? 'Новая запись' : editing ? 'Редактировать запись' : record ? 'Запись журнала' : 'Журнал';
    const back = editing ? journal + '/' + record : record ? journal : autoHref;
    return <ScreenHeader title={title} backHref={back + query} wide={!creating && !editing} />;
  }
  if (isMileage && autoHref) {
    const title = creating ? 'Новое показание' : editing ? 'Редактировать показание' : 'Пробег';
    return <ScreenHeader title={title} backHref={(creating || editing ? autoHref + '/mileage' : autoHref) + query}
      wide={!creating && !editing} />;
  }
  if (autoHref === pathname) {
    return <ScreenHeader title="Автомобиль" backHref="/garage" titleAs="p" />;
  }
  const title = pathname === '/profile/settings' ? 'Настройки аккаунта'
    : pathname.startsWith('/profile') ? 'Мой профиль'
    : pathname.startsWith('/garage') ? 'Мой гараж' : 'Личный кабинет';
  const hasPageTitle = pathname.startsWith('/garage/') || pathname === '/admin';
  return <ScreenHeader title={title} titleAs={hasPageTitle ? 'p' : 'h1'} wide />;
}

export function PrivateTabs({ activeAutos }: { activeAutos: ActiveAutoTarget[] }) {
  const { pathname, query, autoHref, autoId, ownershipId, isJournal, creating, editing } = usePrivateLocation();
  if (creating || editing) return null;
  const target = autoHref
    ? activeAutos.find((auto) => auto.id === autoId && (!ownershipId || auto.ownershipId === ownershipId))
    : activeAutos[0];
  const journalHref = autoHref ? autoHref + '/journal' + query : '/garage/journal';

  return <nav className={styles.tabs} aria-label="Личный кабинет">
    <Link href="/garage" className={styles.tab} aria-current={
      pathname === '/garage' ? 'page' : !isJournal && pathname.startsWith('/garage/') ? 'location' : undefined}>
      <CarFront size={21} aria-hidden="true" />Гараж
    </Link>
    <Link href={journalHref} className={styles.tab} aria-current={
      isJournal ? (pathname === journalHref.split('?')[0] ? 'page' : 'location') : undefined}>
      <NotebookText size={21} aria-hidden="true" />Журнал
    </Link>
    {target ? <Link className={styles.addEvent} href={eventUrl(target.id, target.ownershipId, '/new')}
      aria-label="Добавить событие" title="Добавить событие">
      <Plus size={25} aria-hidden="true" />
    </Link> : <button type="button" className={styles.addEvent} disabled
      aria-label="Добавить событие" title="Нужен активный автомобиль">
      <Plus size={25} aria-hidden="true" />
    </button>}
    <button type="button" className={styles.tab} disabled>
      <Fuel size={21} aria-hidden="true" />Топливо
    </button>
    <Link href="/profile" className={styles.tab}
      aria-current={pathname === '/profile' ? 'page' : pathname.startsWith('/profile/') ? 'location' : undefined}>
      <UserRound size={21} aria-hidden="true" />Профиль
    </Link>
  </nav>;
}
