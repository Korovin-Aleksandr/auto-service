'use client';

import { Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState } from 'react';

import { RequestError, sendJson } from '@/shared/lib/json-request';
import { startNavigationLoading, trackRequestLoading } from '@/shared/lib/loading';

import styles from './fuel-form.module.css';

export function RemoveFuel({ apiUrl, returnUrl, version, hasOdometer }: { apiUrl: string; returnUrl: string; version: number; hasOdometer: boolean }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  async function remove() {
    if (busy) return;
    setBusy(true);
    setErrorMessage('');
    try {
      await trackRequestLoading(async () => {
        await sendJson(apiUrl, 'DELETE', { version });
        dialog.current?.close();
        startNavigationLoading(returnUrl);
        router.replace(returnUrl);
        router.refresh();
      });
    } catch (error) {
      setErrorMessage(error instanceof RequestError ? error.message : 'Не удалось удалить заправку.');
    } finally {
      setBusy(false);
    }
  }

  function resetDialog() {
    setErrorMessage('');
  }

  return <>
    <button className={styles.remove} type="button" onClick={() => dialog.current?.showModal()}>
      <Trash2 size={17} aria-hidden="true" /> Удалить заправку
    </button>
    <dialog className={styles.dialog} ref={dialog} aria-labelledby={titleId}
      onCancel={(event) => { if (busy) event.preventDefault(); }} onClose={resetDialog}>
      <div className={styles.dialogBody}>
        <h2 id={titleId}>Удалить заправку?</h2>
        <p>{hasOdometer ? 'Связанный расход и показание одометра тоже будут удалены.' : 'Связанный расход тоже будет удалён.'}</p>
        {errorMessage && <p className={styles.error} role="alert">{errorMessage}</p>}
        <div className={styles.actions}>
          <button type="button" className={styles.secondary} disabled={busy} onClick={() => dialog.current?.close()}>Отмена</button>
          <button type="button" className={styles.danger} disabled={busy} onClick={remove}>
            {busy ? 'Удаление…' : 'Удалить'}
          </button>
        </div>
      </div>
    </dialog>
  </>;
}
