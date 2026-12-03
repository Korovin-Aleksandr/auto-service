import type { ReactNode } from 'react';

import { PrivateHeader, PrivateTabs } from './private-navigation';
import { RefreshSession } from './refresh-session';
import styles from './private-shell.module.css';

type PrivateShellProps = {
  children: ReactNode;
};

export function PrivateShell({ children }: PrivateShellProps) {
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
