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
    <div className={styles.privateShell}>
      <PrivateHeader />
      <RefreshSession />
      <main className={styles.content}>
        {children}
      </main>
      <PrivateTabs />
    </div>
  );
}

export function AccountScreen() {
  return <AccountSettings />;
}
