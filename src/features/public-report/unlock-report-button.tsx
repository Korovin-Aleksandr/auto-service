'use client';

import { CircleAlert, LockOpen } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { RequestError, sendJson } from '@/shared/lib/json-request';

import styles from './public-report.module.css';

type UnlockReportButtonProps = {
  code: string;
};

export function UnlockReportButton({ code }: UnlockReportButtonProps) {
  const router = useRouter();
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState('');

  async function handleUnlock() {
    if (unlocking) return;
    setUnlocking(true);
    setUnlockError('');
    try {
      await sendJson(`/api/public/reports/${encodeURIComponent(code)}/unlock`, 'POST');
      router.refresh();
    } catch (err) {
      setUnlockError(err instanceof RequestError ? err.message : 'Не удалось открыть отчёт. Попробуйте позже.');
    } finally {
      setUnlocking(false);
    }
  }

  return (
    <div className={styles.unlockWrap}>
      {unlockError && (
        <div className={styles.errorBox} role="alert">
          <CircleAlert size={16} aria-hidden="true" />
          <span>{unlockError}</span>
        </div>
      )}
      <button
        type="button"
        className={styles.unlockBtn}
        disabled={unlocking}
        onClick={handleUnlock}
      >
        <LockOpen size={18} aria-hidden="true" />
        {unlocking ? 'Открываем отчёт…' : 'Открыть подробный отчёт (тест)'}
      </button>
    </div>
  );
}
