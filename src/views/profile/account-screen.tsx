'use client';

import { KeyRound, MonitorSmartphone } from 'lucide-react';
import { useState } from 'react';

import { AuthForm } from '@/features/auth';
import { SessionSettings, type SessionLoad } from '@/features/profile';
import { ScreenHeader } from '@/shared/ui/screen-header';

import styles from './profile.module.css';

type AccountScreenProps = {
  initialSessions?: SessionLoad;
};

export function AccountScreen({ initialSessions }: AccountScreenProps) {
  const [sessionRevision, setSessionRevision] = useState(0);

  return (
    <>
      <ScreenHeader title="Безопасность" wide backHref="/profile" />
      <div className={styles.page}>
        <section className={styles.section}>
          <div className={styles.sectionTitle}>
            <span className={styles.tileIcon}><KeyRound size={19} aria-hidden="true" /></span>
            <h2>Смена пароля</h2>
          </div>
          <AuthForm mode="change" onSuccess={() => setSessionRevision((revision) => revision + 1)} />
        </section>
        <section className={styles.section}>
          <div className={styles.sectionTitle}>
            <span className={styles.tileIcon} data-tone="green"><MonitorSmartphone size={19} aria-hidden="true" /></span>
            <h2>Активные сеансы</h2>
          </div>
          <SessionSettings key={sessionRevision} initialResult={sessionRevision === 0 ? initialSessions : undefined} />
        </section>
      </div>
    </>
  );
}
