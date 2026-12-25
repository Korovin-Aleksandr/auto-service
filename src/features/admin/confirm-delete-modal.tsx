'use client';

import { useState } from 'react';

import { RequestError } from '@/shared/lib/json-request';
import { Field } from '@/shared/ui/form-field';
import { Modal } from '@/shared/ui/modal';

import styles from './admin-forms.module.css';

type ConfirmDeleteModalProps = {
  open: boolean;
  title: string;
  description: string;
  confirmToken: string;
  confirmLabel: string;
  submitLabel: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
};

function ConfirmDeleteBody({
  description,
  confirmToken,
  confirmLabel,
  submitLabel,
  onClose,
  onConfirm,
}: Omit<ConfirmDeleteModalProps, 'open' | 'title'>) {
  const [typed, setTyped] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const normalizedExpected = confirmToken.trim().toLowerCase();
  const matches = typed.trim().toLowerCase() === normalizedExpected;

  async function handleConfirm() {
    if (!matches || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(err instanceof RequestError ? err.message : 'Не удалось выполнить удаление.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={styles.form}>
      {error && <p className={styles.errorBox} role="alert">{error}</p>}

      <div className={styles.dangerBox}>
        <strong>Необратимое каскадное удаление</strong>
        <span>{description}</span>
      </div>

      <Field label={`${confirmLabel}: введите ${confirmToken}`}>
        {(props) => (
          <input
            {...props}
            type="text"
            autoComplete="off"
            value={typed}
            placeholder={confirmToken}
            onChange={(event) => setTyped(event.target.value)}
          />
        )}
      </Field>

      <div className={styles.actions}>
        <button type="button" className={styles.secondaryButton} onClick={onClose} disabled={submitting}>
          Отмена
        </button>
        <button
          type="button"
          className={styles.dangerButton}
          disabled={!matches || submitting}
          onClick={handleConfirm}
        >
          {submitting ? 'Удаление…' : submitLabel}
        </button>
      </div>
    </div>
  );
}

export function ConfirmDeleteModal({ open, title, ...rest }: ConfirmDeleteModalProps) {
  return (
    <Modal open={open} onClose={rest.onClose} title={title} sheet>
      {open && <ConfirmDeleteBody key={rest.confirmToken} {...rest} />}
    </Modal>
  );
}
