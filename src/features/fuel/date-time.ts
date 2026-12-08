import { moscowTimeZone } from '@/shared/lib/calendar-date';

const formatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: moscowTimeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

export function moscowDateTime(timestamp: string | number) {
  const date = typeof timestamp === 'number' ? timestamp : Date.parse(timestamp);
  const parts = Object.fromEntries(formatter.formatToParts(date).map(({ type, value }) => [type, value]));
  return { date: `${parts.year.padStart(4, '0')}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}:${parts.second}` };
}

export function resolveMoscowTime(date: string, time: string, original?: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time)) return null;
  const normalizedTime = time.length === 5 ? time + ':00' : time;
  if (original) {
    const saved = moscowDateTime(original);
    if (date === saved.date && normalizedTime === saved.time) return original;
  }

  const wallTime = Date.parse(`${date}T${normalizedTime}Z`);
  if (!Number.isFinite(wallTime)) return null;
  const halfDay = 12 * 60 * 60 * 1000;
  const candidates = [wallTime - halfDay, wallTime, wallTime + halfDay].map((sample) => {
    const moscow = moscowDateTime(sample);
    const offset = Date.parse(`${moscow.date}T${moscow.time}Z`) - sample;
    return wallTime - offset;
  }).filter((candidate) => {
    const moscow = moscowDateTime(candidate);
    return moscow.date === date && moscow.time === normalizedTime;
  });
  return candidates.length ? new Date(Math.min(...candidates)).toISOString() : null;
}
