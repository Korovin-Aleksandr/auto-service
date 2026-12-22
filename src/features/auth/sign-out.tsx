'use client';

import { LogOut } from 'lucide-react';
import { useState } from 'react';

import { startNavigationLoading, trackRequestLoading } from '@/shared/lib/loading';

import styles from './sign-out.module.css';

export function SignOut() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function signOut() {
    setBusy(true);
    setError(false);
    try {
      await trackRequestLoading(async () => {
        const response = await fetch('/api/auth/sign-out', { method: 'POST' });
        if (!response.ok) throw new Error('Sign out failed');
        startNavigationLoading('/login', { fullReload: true });
        window.location.replace('/login');
      });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.signOut}>
      <button className={styles.signOutButton} type="button" disabled={busy} onClick={signOut}>
        <LogOut size={20} aria-hidden="true" />
        {busy ? 'Выходим…' : 'Выйти из аккаунта'}
      </button>
      {error && <p className={styles.error} role="alert">Не удалось выйти. Попробуйте ещё раз.</p>}
    </div>
  );
}
