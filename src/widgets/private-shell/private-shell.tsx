import { Suspense, type ReactNode } from 'react';

import { RefreshSession } from './refresh-session';
import styles from './private-shell.module.css';
import { ViewportLock } from './viewport-lock';

type PrivateShellFrameProps = {
  header: ReactNode;
  tabs: ReactNode;
  children: ReactNode;
};

export function PrivateShellFrame({ header, tabs, children }: PrivateShellFrameProps) {
  return (
    <div className={styles.privateShell}>
      <Suspense fallback={null}><ViewportLock /></Suspense>
      {header}
      <RefreshSession />
      <main className={styles.content}>
        {children}
      </main>
      {tabs}
    </div>
  );
}
