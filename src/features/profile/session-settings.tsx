'use client';

import { ChevronRight, MonitorSmartphone } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import type { AuthErrorDto, AuthSessionDto, AuthSessionListDto } from '@/entities/session';

import styles from './profile.module.css';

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

export function SessionSettings() {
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
