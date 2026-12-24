import i18n from '@/i18n';

/** The clinics are in Romania: every date and time is shown in this zone, whatever the device says. */
const TIME_ZONE = 'Europe/Bucharest';

const locale = () => (i18n.language?.startsWith('en') ? 'en-GB' : 'ro-RO');
const dateFormat = (options: Intl.DateTimeFormatOptions) => (value: string | Date) =>
  new Intl.DateTimeFormat(locale(), { timeZone: TIME_ZONE, ...options }).format(new Date(value));

export const formatDate = dateFormat({ dateStyle: 'medium' });
export const formatDateTime = dateFormat({ dateStyle: 'medium', timeStyle: 'short' });
export const formatTime = dateFormat({ timeStyle: 'short' });
export const formatWeekday = dateFormat({ weekday: 'long', day: 'numeric', month: 'long' });

export function formatMoney(value: string | number) {
  return new Intl.NumberFormat(locale(), { style: 'currency', currency: 'RON' }).format(Number(value));
}

/** YYYY-MM-DD for an <input type="date">, from a Date in the browser's zone. */
export function toDateInput(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const today = () => toDateInput(new Date());

export function daysFromToday(offset: number) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return toDateInput(d);
}

/** Start and end of a calendar day (browser zone) as ISO instants, for range filters. */
export const dayStartIso = (date: string) => new Date(`${date}T00:00:00`).toISOString();
export const dayEndIso = (date: string) => new Date(`${date}T23:59:59.999`).toISOString();
