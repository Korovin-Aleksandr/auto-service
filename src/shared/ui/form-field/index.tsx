'use client';

import { clsx } from 'clsx';
import { useId, type ReactNode } from 'react';

import styles from './form-field.module.css';

type FieldProps = {
  label: string;
  error?: string;
  icon?: ReactNode;
  children: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => ReactNode;
};

export function Field({ label, error, icon, children }: FieldProps) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.control}>
        {icon && <span className={styles.controlIcon} aria-hidden="true">{icon}</span>}
        {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': error ? id + '-error' : undefined })}
      </div>
      {error && <span id={id + '-error'} className={styles.error}>{error}</span>}
    </div>
  );
}

type SubmitProps = {
  saving: boolean;
  disabled?: boolean;
  savingLabel?: string;
  className?: string;
  children: ReactNode;
};

export function Submit({ saving, disabled, savingLabel = 'Сохранение…', className, children }: SubmitProps) {
  return (
    <button
      className={clsx(styles.primary, className)}
      type="submit"
      disabled={saving || disabled}
      aria-busy={saving || undefined}
    >
      {saving ? savingLabel : children}
    </button>
  );
}
