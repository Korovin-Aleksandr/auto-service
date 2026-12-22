'use client';

import { ChevronRight, MonitorSmartphone } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import type { AuthSessionDto } from '@/entities/session';
import { formatMoscowTimestamp } from '@/shared/lib/calendar-date';
import { startNavigationLoading, trackRequestLoading } from '@/shared/lib/loading';

import styles from './profile.module.css';

export type SessionLoad =
  | { sessions: AuthSessionDto[] }
  | { message: string; needsLogin: boolean };

function readErrorPayload(data: unknown, fallback: string) {
  if (data && typeof data === 'object') {
    const message = 'message' in data && typeof data.message === 'string' ? data.message : fallback;
    const code = 'code' in data && typeof data.code === 'string' ? data.code : '';
    return { message, needsLogin: code === 'SESSION_NOT_FRESH' || code === 'UNAUTHENTICATED' };
  }
  return { message: fallback, needsLogin: false };
}

function readSessionsPayload(data: unknown): AuthSessionDto[] | null {
  if (!data || typeof data !== 'object' || !('sessions' in data) || !Array.isArray(data.sessions)) {
    return null;
  }
  return data.sessions.filter(
    (item): item is AuthSessionDto =>
      Boolean(item)
      && typeof item === 'object'
      && typeof item.id === 'string'
      && typeof item.createdAt === 'string'
      && typeof item.expiresAt === 'string'
      && (typeof item.userAgent === 'string' || item.userAgent === null)
      && typeof item.isCurrent === 'boolean',
  );
}

async function loadSessions(signal?: AbortSignal): Promise<SessionLoad> {
  const response = await fetch('/api/profile/sessions', { signal });
  const data: unknown = await response.json().catch(() => null);
  if (response.ok) {
    const sessions = readSessionsPayload(data);
    if (sessions) return { sessions };
    return { message: 'Не удалось загрузить сеансы.', needsLogin: false };
  }
  return readErrorPayload(data, 'Не удалось загрузить сеансы.');
}

type SessionSettingsProps = {
  initialResult?: SessionLoad;
};

export function SessionSettings({ initialResult }: SessionSettingsProps) {
  const [result, setResult] = useState<SessionLoad | undefined>(initialResult);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (initialResult) return;
    const controller = new AbortController();
    loadSessions(controller.signal).then(setResult).catch(() => {
      if (!controller.signal.aborted) {
        setResult({ message: 'Не удалось загрузить сеансы.', needsLogin: false });
      }
    });
    return () => controller.abort();
  }, [initialResult]);

  async function revoke(session: AuthSessionDto) {
    setBusy(true);
    setError('');
    try {
      await trackRequestLoading(async () => {
        const response = await fetch('/api/profile/sessions/' + encodeURIComponent(session.id), {
          method: 'DELETE',
        });
        if (!response.ok) {
          const payload: unknown = await response.json().catch(() => null);
          setError(readErrorPayload(payload, 'Не удалось завершить сеанс. Попробуйте ещё раз.').message);
          return;
        }
        if (session.isCurrent) {
          startNavigationLoading('/login', { fullReload: true });
          window.location.replace('/login');
          return;
        }
        setResult(await loadSessions());
      });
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
              <p>Начало сеанса <time dateTime={session.createdAt}>{formatMoscowTimestamp(session.createdAt)}</time></p>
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
