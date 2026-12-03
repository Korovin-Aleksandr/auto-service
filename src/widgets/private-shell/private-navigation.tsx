'use client';

import { CarFront, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { ScreenHeader } from '@/shared/ui/screen-header';

import styles from './private-shell.module.css';

const tabs = [
  { href: '/garage', label: 'Гараж', title: 'Мой гараж', icon: CarFront },
  { href: '/profile', label: 'Профиль', title: 'Мой профиль', icon: UserRound },
];

export function PrivateHeader() {
  const pathname = usePathname();
  const current = tabs.find((tab) => pathname === tab.href || pathname.startsWith(tab.href + '/'));
  const title = pathname === '/profile/settings' ? 'Настройки аккаунта' : current?.title ?? 'Личный кабинет';
  const hasPageTitle = pathname.startsWith('/garage/') || pathname === '/admin';
  return <ScreenHeader title={title} titleAs={hasPageTitle ? 'p' : 'h1'} wide />;
}

export function PrivateTabs() {
  const pathname = usePathname();
  return (
    <nav className={styles.tabs} aria-label="Личный кабинет">
      {tabs.map(({ href, label, icon: Icon }) => (
        <Link key={href} className={styles.tab} href={href} aria-current={pathname === href ? 'page' : pathname.startsWith(href + '/') ? 'location' : undefined}>
          <Icon size={21} aria-hidden="true" />
          {label}
        </Link>
      ))}
    </nav>
  );
}
