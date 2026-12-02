'use client';

import { DayPicker, Select, type Labels } from '@daypicker/react';
import dayPickerStyles from '@daypicker/react/style.module.css';
import { format, isValid, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import { CalendarDays, X } from 'lucide-react';
import { useId, useRef, useState, type ComponentProps, type ComponentPropsWithRef } from 'react';

import styles from './date-picker.module.css';

const isoPattern = /^\d{4}-\d{2}-\d{2}$/;
const displayFormat = 'dd.MM.yyyy';
const valueFormat = 'yyyy-MM-dd';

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

const labels: Partial<Labels> = {
  labelNav: () => 'Навигация по календарю',
  labelMonthDropdown: () => 'Месяц',
  labelYearDropdown: () => 'Год',
  labelNext: () => 'Следующий месяц',
  labelPrevious: () => 'Предыдущий месяц',
  labelDayButton: (day, { today, selected }) =>
    format(day, 'EEEE, d MMMM yyyy', { locale: ru }) +
    (today ? ', сегодня' : '') + (selected ? ', выбрано' : ''),
};

const classNames = {
  ...dayPickerStyles,
  day_button: dayPickerStyles.day_button + ' ' + styles.dayButton,
  selected: dayPickerStyles.selected + ' ' + styles.selected,
  dropdown_root: dayPickerStyles.dropdown_root + ' ' + styles.dropdown,
  caption_label: dayPickerStyles.caption_label + ' ' + styles.caption,
};

function CalendarSelect(props: ComponentProps<typeof Select>) {
  const id = useId();
  return <Select {...props} id={props.id ?? id} />;
}

const calendarComponents = { Select: CalendarSelect };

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
  const titleId = useId();
  const dialogId = useId();
  const [open, setOpen] = useState(false);
  const selected = parseDate(value);
  const earliest = min ? parseDate(min) : undefined;
  const latest = parseDate(max);
  const selectionInRange = selected && (!earliest || selected >= earliest) && (!latest || selected <= latest)
    ? selected
    : undefined;
  const startMonth = earliest ?? parseISO('1886-01-01');

  function openCalendar() {
    dialog.current?.showModal();
    setOpen(true);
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
        onChange={(event) => onChange(readInput(event.currentTarget.value))}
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
      <dialog id={dialogId} ref={dialog} className={styles.dialog} aria-labelledby={titleId} onClose={() => setOpen(false)}>
        <div className={styles.header}>
          <h2 id={titleId}>{label}</h2>
          <button type="button" className={styles.close} aria-label="Закрыть календарь" onClick={() => dialog.current?.close()}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {open && (
          <DayPicker
            mode="single"
            required
            className={styles.calendar}
            classNames={classNames}
            components={calendarComponents}
            labels={labels}
            locale={ru}
            today={latest}
            selected={selectionInRange}
            onSelect={(day) => {
              onChange(format(day, valueFormat));
              dialog.current?.close();
            }}
            defaultMonth={selectionInRange ?? latest}
            startMonth={selected && !earliest && selected < startMonth ? selected : startMonth}
            endMonth={latest}
            disabled={[...(earliest ? [{ before: earliest }] : []), ...(latest ? [{ after: latest }] : [])]}
            captionLayout="dropdown"
            navLayout="around"
            reverseYears
            fixedWeeks
            autoFocus
          />
        )}
      </dialog>
    </div>
  );
}
