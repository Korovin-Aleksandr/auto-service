'use client';

import { KeyRound, MonitorSmartphone } from 'lucide-react';
import { useState } from 'react';

import { AuthForm } from '@/features/auth';
import { SessionSettings, type SessionLoad } from '@/features/profile';

import styles from './profile.module.css';

type AccountScreenProps = {
  initialSessions?: SessionLoad;
};

export function AccountScreen({ initialSessions }: AccountScreenProps) {
  const [sessionRevision, setSessionRevision] = useState(0);

  return (
    <>
      <section className={styles.section}>
        <div className={styles.sectionTitle}>
          <span className={styles.tileIcon}><KeyRound size={20} aria-hidden="true" /></span>
          <h2>Смена пароля</h2>
        </div>
        <AuthForm mode="change" onSuccess={() => setSessionRevision((revision) => revision + 1)} />
      </section>
      <section className={styles.section}>
        <div className={styles.sectionTitle}>
          <span className={styles.tileIcon}><MonitorSmartphone size={20} aria-hidden="true" /></span>
          <h2>Активные сеансы</h2>
        </div>
        <SessionSettings key={sessionRevision} initialResult={sessionRevision === 0 ? initialSessions : undefined} />
      </section>
    </>
  );
}
