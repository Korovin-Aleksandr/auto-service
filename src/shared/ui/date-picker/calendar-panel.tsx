'use client';

import { DayPicker, Select, type Labels } from '@daypicker/react';
import dayPickerStyles from '@daypicker/react/style.module.css';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import { useId, type ComponentProps } from 'react';

import styles from './date-picker.module.css';

const valueFormat = 'yyyy-MM-dd';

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

type CalendarPanelProps = {
  selected?: Date;
  earliest?: Date;
  latest?: Date;
  startMonth: Date;
  onSelect: (isoDate: string) => void;
};

export function CalendarPanel({ selected, earliest, latest, startMonth, onSelect }: CalendarPanelProps) {
  const disabled = [...(earliest ? [{ before: earliest }] : []), ...(latest ? [{ after: latest }] : [])];

  function handleSelect(day: Date) {
    onSelect(format(day, valueFormat));
  }

  return (
    <DayPicker
      mode="single"
      required
      className={styles.calendar}
      classNames={classNames}
      components={calendarComponents}
      labels={labels}
      locale={ru}
      today={latest}
      selected={selected}
      onSelect={handleSelect}
      defaultMonth={selected ?? latest}
      startMonth={startMonth}
      endMonth={latest}
      disabled={disabled}
      captionLayout="dropdown"
      navLayout="around"
      reverseYears
      fixedWeeks
      autoFocus
    />
  );
}
