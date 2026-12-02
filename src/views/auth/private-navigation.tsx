'use client';

import { House, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { ScreenHeader } from '@/shared/ui/screen-header';

import { SignOut } from './session-controls';
import styles from './auth.module.css';

const tabs = [
  { href: '/dashboard', label: 'Сводка', title: 'Личный кабинет', icon: House },
  { href: '/profile/settings', label: 'Профиль', title: 'Настройки аккаунта', icon: UserRound },
];

export function PrivateHeader() {
  const pathname = usePathname();
  const current = tabs.find((tab) => tab.href === pathname);
  return <ScreenHeader title={current?.title ?? 'Личный кабинет'} action={<SignOut />} wide />;
}

export function PrivateTabs() {
  const pathname = usePathname();
  return (
    <nav className={styles.tabs} aria-label="Личный кабинет">
      {tabs.map(({ href, label, icon: Icon }) => (
        <Link key={href} className={styles.tab} href={href} aria-current={pathname === href ? 'page' : undefined}>
          <Icon size={21} aria-hidden="true" />
          {label}
        </Link>
      ))}
    </nav>
  );
}
