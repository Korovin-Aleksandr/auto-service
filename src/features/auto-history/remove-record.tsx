'use client';

import { Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState } from 'react';

import { RequestError, sendJson } from '@/shared/lib/json-request';

import styles from './history-form.module.css';

type RemoveHistoryRecordProps = {
  apiUrl: string;
  returnUrl: string;
  version: number;
  kind: 'event' | 'mileage';
};

export function RemoveHistoryRecord({ apiUrl, returnUrl, version, kind }: RemoveHistoryRecordProps) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const labelId = useId();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const label = kind === 'event' ? 'Удалить запись' : 'Удалить показание';

  async function onDelete() {
    setBusy(true);
    setMessage('');
    try {
      await sendJson(apiUrl, 'DELETE', { version });
      dialog.current?.close();
      router.replace(returnUrl);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof RequestError ? error.message : 'Не удалось удалить запись. Попробуйте ещё раз.');
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button type="button" className={styles.removeItem} onClick={() => dialog.current?.showModal()}>
      <Trash2 size={17} aria-hidden="true" />{label}
    </button>
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={labelId}
      onCancel={(event) => { if (busy) event.preventDefault(); }} onClose={() => setMessage('')}>
      <div className={styles.sectionBody}>
        <h2 id={labelId}>{label}?</h2>
        <p>{kind === 'event'
          ? 'Вместе с записью удалятся позиции, история изменений, показание одометра и связанный расход.'
          : 'Показание будет удалено из истории одометра.'}</p>
        {message && <p className={styles.error} role="alert">{message}</p>}
        <div className={styles.columns}>
          <button type="button" className={styles.secondary} disabled={busy} onClick={() => dialog.current?.close()}>
            Отмена
          </button>
          <button type="button" className={styles.danger} disabled={busy} onClick={onDelete}>
            {busy ? 'Удаление…' : 'Удалить'}
          </button>
        </div>
      </div>
    </dialog>
  </>;
}
