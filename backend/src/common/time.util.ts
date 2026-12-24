import { Weekday } from '../../generated/prisma/client';

/** All clinic opening hours / availability are stored as local clinic time. */
export const CLINIC_TZ = process.env.CLINIC_TIMEZONE ?? 'Europe/Bucharest';

const WEEKDAYS: Weekday[] = [
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
];

export const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

/** "09:30" -> Date used for @db.Time columns (1970-01-01T09:30Z). */
export function parseTime(hhmm: string): Date {
  return new Date(`1970-01-01T${hhmm}:00.000Z`);
}

/** @db.Time Date -> minutes since midnight. */
export function timeToMinutes(date: Date): number {
  return date.getUTCHours() * 60 + date.getUTCMinutes();
}

/** @db.Time Date -> "09:30". */
export function formatTime(date: Date): string {
  const h = String(date.getUTCHours()).padStart(2, '0');
  const m = String(date.getUTCMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function minutesToHHmm(minutes: number): string {
  const h = String(Math.floor(minutes / 60)).padStart(2, '0');
  const m = String(minutes % 60).padStart(2, '0');
  return `${h}:${m}`;
}

/** Calendar weekday of a "YYYY-MM-DD" date (independent of time zone). */
export function weekdayOfDate(dateStr: string): Weekday {
  return WEEKDAYS[new Date(`${dateStr}T00:00:00Z`).getUTCDay()];
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "YYYY-MM-DD" -> Date at UTC midnight (for @db.Date columns). */
export function dateOnly(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

/** Offset (in minutes) between UTC and the time zone at a given instant. */
function tzOffsetMinutes(utcMs: number, tz: string): number {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const p: Record<string, string> = {};
  for (const part of dtf.formatToParts(new Date(utcMs))) {
    p[part.type] = part.value;
  }
  const asUtc = Date.UTC(
    Number(p.year),
    Number(p.month) - 1,
    Number(p.day),
    Number(p.hour),
    Number(p.minute),
    Number(p.second),
  );
  return (asUtc - Math.floor(utcMs / 1000) * 1000) / 60000;
}

/** Local clinic date + minutes since midnight -> real UTC instant. */
export function localToUtc(
  dateStr: string,
  minutes: number,
  tz: string = CLINIC_TZ,
): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const guess = Date.UTC(y, m - 1, d, 0, minutes);
  const off1 = tzOffsetMinutes(guess, tz);
  let utc = guess - off1 * 60000;
  const off2 = tzOffsetMinutes(utc, tz);
  if (off2 !== off1) utc = guess - off2 * 60000;
  return new Date(utc);
}

/** Real UTC instant -> local clinic date ("YYYY-MM-DD") and minutes. */
export function utcToLocal(date: Date, tz: string = CLINIC_TZ) {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  const p: Record<string, string> = {};
  for (const part of dtf.formatToParts(date)) p[part.type] = part.value;
  return {
    dateStr: `${p.year}-${p.month}-${p.day}`,
    minutes: Number(p.hour) * 60 + Number(p.minute),
  };
}

/** Human readable local date/time for notifications and emails. */
export function formatLocal(date: Date, lang: 'ro' | 'en'): string {
  return new Intl.DateTimeFormat(lang === 'ro' ? 'ro-RO' : 'en-GB', {
    timeZone: CLINIC_TZ,
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

/** Both language versions of the same formatted date. */
export function formatLocalBoth(date: Date) {
  return { ro: formatLocal(date, 'ro'), en: formatLocal(date, 'en') };
}
