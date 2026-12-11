'use client';

import { format, isValid, parseISO } from 'date-fns';
import { CalendarDays, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import {
  useId, useRef, useState,
  type ChangeEvent, type ComponentPropsWithRef, type MouseEvent, type PointerEvent,
} from 'react';

import styles from './date-picker.module.css';

const CalendarPanel = dynamic(
  () => import('./calendar-panel').then((mod) => mod.CalendarPanel),
  { ssr: false },
);

const isoPattern = /^\d{4}-\d{2}-\d{2}$/;
const displayFormat = 'dd.MM.yyyy';
const valueFormat = 'yyyy-MM-dd';
const defaultStartMonth = parseISO('1886-01-01');

function parseDate(value: string) {
  if (!isoPattern.test(value) || value.startsWith('0000')) return undefined;
  const date = parseISO(value);
  return isValid(date) && format(date, valueFormat) === value ? date : undefined;
}

function readInput(value: string) {
  const match = /^(\d{2})\.?(\d{2})\.?(\d{4})$/.exec(value);
  if (!match) return value;
  const [, day, month, year] = match;
  const iso = `${year}-${month}-${day}`;
  return parseDate(iso) ? iso : value;
}

type DatePickerProps = Pick<ComponentPropsWithRef<'input'>,
  'id' | 'name' | 'onBlur' | 'ref' | 'required' | 'disabled' | 'aria-invalid' | 'aria-describedby'
> & {
  label: string;
  value: string;
  max: string;
  min?: string;
  onChange: (value: string) => void;
};

export function DatePicker({ label, value, min, max, onChange, ...inputProps }: DatePickerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pointerDownOnBackdrop = useRef(false);
  const titleId = useId();
  const dialogId = useId();
  const [open, setOpen] = useState(false);
  const selected = parseDate(value);
  const earliest = min ? parseDate(min) : undefined;
  const latest = parseDate(max);
  const selectionInRange = selected && (!earliest || selected >= earliest) && (!latest || selected <= latest)
    ? selected
    : undefined;
  const baseStartMonth = earliest ?? defaultStartMonth;
  const startMonth = selected && !earliest && selected < baseStartMonth ? selected : baseStartMonth;

  function openCalendar() {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
    setOpen(true);
  }

  function closeCalendar() {
    dialog.current?.close();
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    onChange(readInput(event.currentTarget.value));
  }

  function handleSelect(isoDate: string) {
    onChange(isoDate);
    closeCalendar();
  }

  function handleDialogPointerDown(event: PointerEvent<HTMLDialogElement>) {
    pointerDownOnBackdrop.current = event.target === event.currentTarget;
  }

  function handleDialogClick(event: MouseEvent<HTMLDialogElement>) {
    if (pointerDownOnBackdrop.current && event.target === event.currentTarget) {
      closeCalendar();
    }
    pointerDownOnBackdrop.current = false;
  }

  return (
    <div className={styles.field}>
      <input
        {...inputProps}
        className={styles.input}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="ДД.ММ.ГГГГ"
        value={selected ? format(selected, displayFormat) : value}
        onChange={handleInputChange}
      />
      <button
        type="button"
        className={styles.trigger}
        aria-label={`Открыть календарь: ${label.toLowerCase()}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={dialogId}
        disabled={inputProps.disabled}
        onClick={openCalendar}
      >
        <CalendarDays size={19} aria-hidden="true" />
      </button>
      <dialog
        id={dialogId}
        ref={dialog}
        className={styles.dialog}
        aria-labelledby={titleId}
        onClose={() => setOpen(false)}
        onPointerDown={handleDialogPointerDown}
        onClick={handleDialogClick}
      >
        <div className={styles.header}>
          <h2 id={titleId}>{label}</h2>
          <button type="button" className={styles.close} aria-label="Закрыть календарь" onClick={closeCalendar}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {open && (
          <CalendarPanel
            selected={selectionInRange}
            earliest={earliest}
            latest={latest}
            startMonth={startMonth}
            onSelect={handleSelect}
          />
        )}
      </dialog>
    </div>
  );
}
