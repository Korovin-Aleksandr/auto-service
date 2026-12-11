'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { RequestError, sendJson } from '@/shared/lib/json-request';

import styles from './auto-forms.module.css';

type PrimaryButtonProps = {
  id: string;
};

export function PrimaryButton({ id }: PrimaryButtonProps) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function makePrimary() {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await sendJson('/api/autos/' + id + '/primary', 'PUT');
      router.refresh();
    } catch (error) {
      setError(error instanceof RequestError ? error.message : 'Не удалось выбрать основной автомобиль.');
    } finally {
      setSaving(false);
    }
  }

  return <>
    <button type="button" className={styles.secondary} disabled={saving} onClick={makePrimary}>
      {saving ? 'Сохранение…' : 'Сделать основным'}
    </button>
    {error && <p className={styles.notice} role="alert">{error}</p>}
  </>;
}
