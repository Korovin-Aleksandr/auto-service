'use client';

import { AlertTriangle } from 'lucide-react';
import { Controller, type Control, type FieldPathByValue, type FieldValues } from 'react-hook-form';

import { RequestError } from '@/shared/lib/json-request';
import { DatePicker } from '@/shared/ui/date-picker';
import { Field } from '@/shared/ui/form-field';

import styles from './history-form.module.css';

type HistoryDateProps<T extends FieldValues> = {
  control: Control<T>;
  name: FieldPathByValue<T, string>;
  label: string;
  today: string;
  min?: string;
};

export function HistoryDate<T extends FieldValues>({ control, name, label, today, min }: HistoryDateProps<T>) {
  return <Controller control={control} name={name} render={({ field, fieldState }) => (
    <Field label={label} error={fieldState.error?.message}>
      {(props) => <DatePicker {...props} {...field} label={label} min={min} max={today} required />}
    </Field>
  )} />;
}

export function mileageConflict(error: unknown) {
  return error instanceof RequestError && error.code === 'MILEAGE_CONFIRMATION_REQUIRED';
}

type MileageConfirmationProps = {
  saving: boolean;
  onConfirm: () => void;
};

export function MileageConfirmation({ saving, onConfirm }: MileageConfirmationProps) {
  return <div className={styles.warning}>
    <p role="alert"><AlertTriangle size={18} aria-hidden="true" />
      Показание расходится с соседними записями. Проверьте дату и пробег или подтвердите значение.</p>
    <button className={styles.secondary} type="button" disabled={saving} onClick={onConfirm}>
      Подтвердить показание
    </button>
  </div>;
}
