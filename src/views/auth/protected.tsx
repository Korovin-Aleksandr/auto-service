import { ChevronRight, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';

import { getAuthSession } from '@/server/auth';

import { PrivateHeader, PrivateTabs } from './private-navigation';
import { AccountSettings, RefreshSession } from './session-controls';
import styles from './auth.module.css';

export async function ProtectedShell({ children }: { children: ReactNode }) {
  const session = await getAuthSession();
  if (!session?.user.emailVerified) redirect('/login');

  return (
    <div className={styles.dashboard}>
      <PrivateHeader />
      <RefreshSession />
      <main className={styles.content}>
        {children}
      </main>
      <PrivateTabs />
    </div>
  );
}

export function DashboardScreen() {
  return (
    <section className={styles.section}>
      <div className={styles.summary}>
        <span className={styles.tileIcon}><ShieldCheck size={20} aria-hidden="true" /></span>
        <div>
          <h2>Почта подтверждена</h2>
          <p>Пароль и активные сеансы доступны в настройках аккаунта.</p>
        </div>
      </div>
      <Link href="/profile/settings" className={styles.rowLink}>
        Настройки аккаунта <ChevronRight size={18} aria-hidden="true" />
      </Link>
    </section>
  );
}

export function AccountScreen() {
  return <AccountSettings />;
}
