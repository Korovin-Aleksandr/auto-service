'use client';

import { ChevronRight, KeyRound, LogOut, MonitorSmartphone } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import type { AuthErrorDto, AuthSessionDto, AuthSessionListDto } from '@/features/auth';

import { AuthForm } from './form';
import styles from './auth.module.css';

type SessionLoad =
  | { sessions: AuthSessionDto[] }
  | { message: string; needsLogin: boolean };

async function loadSessions(signal?: AbortSignal): Promise<SessionLoad> {
  const response = await fetch('/api/profile/sessions', { signal });
  if (response.ok) {
    const data: AuthSessionListDto = await response.json();
    return { sessions: data.sessions };
  }
  const error: AuthErrorDto = await response.json();
  return {
    message: error.message,
    needsLogin: error.code === 'SESSION_NOT_FRESH' || error.code === 'UNAUTHENTICATED',
  };
}

const formatDate = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium', timeStyle: 'short' });

export function RefreshSession() {
  const router = useRouter();

  useEffect(() => {
    const controller = new AbortController();
    let nextCheck = 0;
    let pending = false;

    async function checkSession() {
      if (document.visibilityState !== 'visible' || pending || Date.now() < nextCheck) return;
      pending = true;
      nextCheck = Date.now() + 60_000;
      try {
        const response = await fetch('/api/auth/get-session', { method: 'POST', signal: controller.signal });
        if (response.status === 401 && !controller.signal.aborted) router.replace('/login');
        if (response.ok) nextCheck = Date.now() + 5 * 60_000;
      } catch {
        // При следующем взаимодействии проверка повторится.
      } finally {
        pending = false;
      }
    }

    void checkSession();
    const options = { signal: controller.signal };
    document.addEventListener('visibilitychange', checkSession, options);
    window.addEventListener('focus', checkSession, options);
    window.addEventListener('pointerdown', checkSession, options);
    window.addEventListener('keydown', checkSession, options);
    window.addEventListener('scroll', checkSession, { ...options, capture: true });
    return () => controller.abort();
  }, [router]);

  return null;
}

export function SignOut() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function signOut() {
    setBusy(true);
    setError(false);
    try {
      const response = await fetch('/api/auth/sign-out', { method: 'POST' });
      if (!response.ok) throw new Error('Sign out failed');
      window.location.replace('/login');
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

function SessionSettings() {
  const [result, setResult] = useState<SessionLoad>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    loadSessions(controller.signal).then(setResult).catch(() => {
      if (!controller.signal.aborted) {
        setResult({ message: 'Не удалось загрузить сеансы.', needsLogin: false });
      }
    });
    return () => controller.abort();
  }, []);

  async function revoke(session: AuthSessionDto) {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/profile/sessions/' + encodeURIComponent(session.id), {
        method: 'DELETE',
      });
      if (!response.ok) {
        const payload: AuthErrorDto = await response.json();
        setError(payload.message);
        return;
      }
      if (session.isCurrent) {
        window.location.replace('/login');
        return;
      }
      setResult(await loadSessions());
    } catch {
      setError('Не удалось завершить сеанс. Попробуйте ещё раз.');
    } finally {
      setBusy(false);
    }
  }

  if (!result) return <p role="status">Загрузка сеансов…</p>;
  if ('message' in result) {
    return (
      <>
        <p className={styles.error} role="alert">{result.message}</p>
        {result.needsLogin && (
          <Link className={styles.rowLink} href="/login">
            Войти снова <ChevronRight size={18} aria-hidden="true" />
          </Link>
        )}
      </>
    );
  }
  if (!result.sessions.length) return <p>Активных сеансов нет.</p>;

  return (
    <>
      <ul className={styles.sessions}>
        {result.sessions.map((session) => (
          <li key={session.id} className={styles.sessionRow}>
            <span className={styles.tileIcon}><MonitorSmartphone size={19} aria-hidden="true" /></span>
            <div className={styles.sessionInfo}>
              <strong>{session.isCurrent ? 'Текущий сеанс' : 'Другой сеанс'}</strong>
              {!session.isCurrent && <p>{session.userAgent ?? 'Устройство не определено'}</p>}
              <p>Начало сеанса <time dateTime={session.createdAt}>{formatDate.format(new Date(session.createdAt))}</time></p>
              <button type="button" className={styles.secondaryAction} disabled={busy} onClick={() => revoke(session)}>
                {session.isCurrent ? 'Выйти из текущего сеанса' : 'Завершить сеанс'}
              </button>
            </div>
          </li>
        ))}
      </ul>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </>
  );
}

export function AccountSettings() {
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
        <SessionSettings key={sessionRevision} />
      </section>
    </>
  );
}
