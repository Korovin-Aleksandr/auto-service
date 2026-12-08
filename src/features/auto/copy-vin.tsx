'use client';

import { Check, Copy } from 'lucide-react';
import { useState } from 'react';

import styles from './copy-vin.module.css';

export function CopyVin({ vin }: { vin: string }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle');

  async function copyVin() {
    try {
      await navigator.clipboard.writeText(vin);
      setStatus('copied');
    } catch {
      setStatus('error');
    }
  }

  return <>
    <button type="button" className={styles.button} aria-label="Скопировать VIN" onClick={copyVin}>
      {status === 'copied' ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}
    </button>
    <span role="status" className={status === 'error' ? styles.error : styles.status}>
      {status === 'copied' ? 'VIN скопирован' : status === 'error' ? 'Не удалось скопировать VIN' : ''}
    </span>
  </>;
}
