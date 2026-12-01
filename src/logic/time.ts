import type { DateString, Weekday } from '../types.ts';

export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
export const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export const ICS_DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function parseTime(t: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t);
  if (!m) throw new Error(`Bad time: ${t}`);
  return Number(m[1]) * 60 + Number(m[2]);
}

export function formatClock(min: number, withSuffix = true): string {
  const h24 = Math.floor(min / 60) % 24;
  const m = min % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const mm = m === 0 ? '' : `:${String(m).padStart(2, '0')}`;
  if (!withSuffix) return `${h12}${mm}`;
  return `${h12}${mm}${h24 < 12 ? 'am' : 'pm'}`;
}

/** "4:30 – 5pm", dropping the first suffix when both share it. */
export function formatRange(start: number, end: number): string {
  const sameHalf = (start % 1440 < 720) === (end % 1440 < 720);
  return `${formatClock(start, !sameHalf)} – ${formatClock(end)}`;
}

export function formatDays(days: readonly Weekday[]): string {
  return days.map((d) => DAY_SHORT[d]).join('/');
}

/** Parses `YYYY-MM-DD` into UTC-midnight milliseconds (no local-TZ drift). */
export function dateToUtc(d: DateString): number {
  const [y, m, day] = d.split('-').map(Number);
  return Date.UTC(y, m - 1, day);
}

export function utcToDate(ms: number): DateString {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export function weekdayOf(d: DateString): Weekday {
  return ((new Date(dateToUtc(d)).getUTCDay() + 6) % 7) as Weekday;
}

export function addDays(d: DateString, n: number): DateString {
  return utcToDate(dateToUtc(d) + n * 86_400_000);
}

export function formatDate(d: DateString, withYear = true): string {
  const [y, m, day] = d.split('-').map(Number);
  const wd = DAY_SHORT[weekdayOf(d)];
  return `${wd}, ${MONTHS[m - 1]} ${day}${withYear ? `, ${y}` : ''}`;
}

/** Formats a Victoria wall-clock `YYYY-MM-DDTHH:MM`. */
export function formatLocalDateTime(dt: string): string {
  const [date, time] = dt.split('T');
  return `${formatDate(date)} at ${formatClock(parseTime(time))}`;
}

/** Counts occurrences of the given weekdays between two dates, inclusive. */
export function countOccurrences(startDate: DateString, endDate: DateString, days: readonly Weekday[]): number {
  let n = 0;
  for (let t = dateToUtc(startDate); t <= dateToUtc(endDate); t += 86_400_000) {
    if (days.includes(((new Date(t).getUTCDay() + 6) % 7) as Weekday)) n++;
  }
  return n;
}

/** Today's date in the browser's local time zone. */
export function todayString(now = new Date()): DateString {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
