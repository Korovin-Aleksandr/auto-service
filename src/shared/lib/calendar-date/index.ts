import { z } from 'zod';

export const calendarDateSchema = z.iso.date({ error: 'Укажите дату.' }).refine(
  (value) => value >= '0001-01-01', 'Укажите корректную дату.',
);

const calendarDateFormat = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

export function formatCalendarDate(value: string) {
  return calendarDateFormat.format(new Date(value + 'T12:00:00Z'));
}

export const moscowTimeZone = 'Europe/Moscow';

const moscowTimestampFormat = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: moscowTimeZone,
});

export function formatMoscowTimestamp(value: string) {
  return moscowTimestampFormat.format(new Date(value));
}
