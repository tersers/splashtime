/**
 * PerfectMind (Oak Bay, Esquimalt, Panorama, SEAPARC; Victoria too).
 *
 * The public booking pages load their courses from `BookMe4BookingPagesV2/CoursesV2`,
 * a form POST that needs the page's anti-forgery token and session cookie. It
 * pages by date: each reply's `nextKey` is the date to restart the range from,
 * and a reply with nothing new means the end.
 */
import type { Weekday } from '../../src/types.ts';
import { Session, parsePrice, to24h } from './http.ts';
import type { RawClass, Source } from './types.ts';

/** PerfectMind's default "all programs" widget; every site here has it. */
const WIDGET = '15f6af07-39c5-473e-b053-96653f77a406';

interface PmOccurrence {
  /** `/Date(ms)/`, local midnight of the class day. */
  StartDate: string;
  DurationInMinutes: number;
}

interface PmCourse {
  EventId: string;
  CourseIdTrimmed: string;
  EventName: string;
  FormattedStartTime: string;
  Occurrences: PmOccurrence[];
  MinAge: number | null;
  MinAgeMonths: number | null;
  MaxAge: number | null;
  MaxAgeMonths: number | null;
  NoAgeRestriction: boolean;
  PriceRange: string;
  /** "4 spots left", "1 spot left", "FULL - Waitlist Available", "Full", or blank before registration opens. */
  Spots: string | null;
}

const NO_UPPER_AGE = 18 * 12;

/** Spaces left from PerfectMind's `Spots` text; undefined when it doesn't say. */
export function pmSpots(spots: string | null): number | undefined {
  if (!spots) return undefined;
  const n = /(\d+)\s+spots?\s+left/i.exec(spots);
  if (n) return Number(n[1]);
  return /\bfull\b/i.test(spots) ? 0 : undefined;
}

/** For a full class: "FULL - Waitlist Available" has one open, a bare "Full" doesn't. */
export function pmWaitlist(spots: string | null): boolean | undefined {
  if (pmSpots(spots) !== 0) return undefined;
  return /waitlist available/i.test(spots!);
}

function msOf(dotnetDate: string): number {
  const m = /\/Date\((-?\d+)/.exec(dotnetDate);
  if (!m) throw new Error(`Unreadable date ${dotnetDate}`);
  return Number(m[1]);
}

/** The class day. Local midnight is 07:00 or 08:00 UTC, so the UTC date is the local date. */
function dayOf(o: PmOccurrence): string {
  return new Date(msOf(o.StartDate)).toISOString().slice(0, 10);
}

/**
 * PerfectMind ages are inclusive on both ends: "3y–5y11m" admits up to the day
 * before turning 6, and "3 to 5" (years only) admits all of age 5.
 */
export function pmAges(c: Pick<PmCourse, 'MinAge' | 'MinAgeMonths' | 'MaxAge' | 'MaxAgeMonths' | 'NoAgeRestriction'>): [number, number] {
  if (c.NoAgeRestriction) return [0, NO_UPPER_AGE];
  const min = (c.MinAge ?? 0) * 12 + (c.MinAgeMonths ?? 0);
  let max: number;
  if (c.MaxAge === null && c.MaxAgeMonths === null) max = NO_UPPER_AGE;
  else if (c.MaxAgeMonths !== null) max = (c.MaxAge ?? 0) * 12 + c.MaxAgeMonths + 1;
  else max = (c.MaxAge! + 1) * 12;
  return [min, max];
}

/** Weekdays a course meets on. A day seen only once in a longer course is a make-up class, not a pattern. */
function meetingDays(occ: PmOccurrence[]): Weekday[] {
  const counts = new Map<Weekday, number>();
  for (const o of occ) {
    const wd = ((new Date(msOf(o.StartDate)).getUTCDay() + 6) % 7) as Weekday;
    counts.set(wd, (counts.get(wd) ?? 0) + 1);
  }
  const regular = [...counts].filter(([, n]) => n > 1 || occ.length < 3).map(([d]) => d);
  return regular.sort((a, b) => a - b);
}

async function fetchCalendar(host: string, org: string, calendarId: string, from: string, to: string): Promise<PmCourse[]> {
  const base = `https://${host}/${org}/Clients`;
  const http = new Session();
  const page = await http.text(`${base}/BookMe4BookingPages/BookingCoursesPage?calendarId=${calendarId}&widgetId=${WIDGET}&embed=False`);
  const token = /name="__RequestVerificationToken"[^>]*value="([^"]+)"/.exec(page)?.[1];
  if (!token) throw new Error(`${host}: no form token on calendar ${calendarId}'s page`);

  const courses = new Map<string, PmCourse>();
  let start = from;
  for (let n = 0; n < 50; n++) {
    const body = new URLSearchParams({
      calendarId,
      widgetId: WIDGET,
      page: String(n),
      'values[0][Name]': 'Date Range',
      'values[0][Value]': `${start}T00:00:00.000Z`,
      'values[0][Value2]': `${to}T00:00:00.000Z`,
      'values[0][ValueKind]': '6',
      bookingMode: '0',
      __RequestVerificationToken: token,
    });
    const reply = await http.json<{ courses: PmCourse[]; nextKey: string | null }>(`${base}/BookMe4BookingPagesV2/CoursesV2`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Requested-With': 'XMLHttpRequest' },
      body: body.toString(),
    });
    const fresh = reply.courses.filter((c) => !courses.has(c.EventId));
    for (const c of fresh) courses.set(c.EventId, c);
    if (fresh.length === 0 || !reply.nextKey) return [...courses.values()];
    start = reply.nextKey.slice(0, 10);
  }
  throw new Error(`${host}: calendar ${calendarId} kept paging past 50 requests`);
}

export async function fetchPerfectMind(
  poolId: string,
  source: Extract<Source, { platform: 'perfectmind' }>,
  from: string,
  to: string,
): Promise<RawClass[]> {
  const out: RawClass[] = [];
  for (const calendarId of source.calendarIds) {
    const bookingPage = `https://${source.host}/${source.org}/Clients/BookMe4BookingPages/BookingCoursesPage?calendarId=${calendarId}&widgetId=${WIDGET}&embed=False`;
    for (const c of await fetchCalendar(source.host, source.org, calendarId, from, to)) {
      const occ = c.Occurrences ?? [];
      if (occ.length === 0) continue;
      const days = occ.map(dayOf).sort();
      const [ageMin, ageMax] = pmAges(c);
      out.push({
        poolId,
        name: c.EventName,
        courseCode: c.CourseIdTrimmed,
        startDate: days[0],
        endDate: days[days.length - 1],
        days: meetingDays(occ),
        start: to24h(c.FormattedStartTime),
        durationMin: occ[0].DurationInMinutes,
        ageMinMonths: ageMin,
        ageMaxMonths: ageMax,
        price: parsePrice(c.PriceRange),
        classCount: occ.length,
        registrationUrl: bookingPage,
        spotsLeft: pmSpots(c.Spots),
        waitlist: pmWaitlist(c.Spots),
      });
    }
  }
  return out;
}
