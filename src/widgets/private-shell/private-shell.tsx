import type { ReactNode } from 'react';

import { RefreshSession } from './refresh-session';
import styles from './private-shell.module.css';

type PrivateShellFrameProps = {
  header: ReactNode;
  tabs: ReactNode;
  children: ReactNode;
};

export function PrivateShellFrame({ header, tabs, children }: PrivateShellFrameProps) {
  return (
    <div className={styles.privateShell}>
      {header}
      <RefreshSession />
      <main className={styles.content}>
        {children}
      </main>
      {tabs}
    </div>
  );
}
