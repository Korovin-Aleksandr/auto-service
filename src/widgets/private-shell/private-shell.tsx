import type { ReactNode } from 'react';

import type { ActiveAutoTarget } from '@/entities/auto';

import { PrivateHeader, PrivateTabs } from './private-navigation';
import { RefreshSession } from './refresh-session';
import styles from './private-shell.module.css';

type PrivateShellProps = {
  children: ReactNode;
  activeAutos: ActiveAutoTarget[];
};

export function PrivateShell({ children, activeAutos }: PrivateShellProps) {
  return (
    <div className={styles.privateShell}>
      <PrivateHeader activeAutos={activeAutos} />
      <RefreshSession />
      <main className={styles.content}>
        {children}
      </main>
      <PrivateTabs activeAutos={activeAutos} />
    </div>
  );
}
