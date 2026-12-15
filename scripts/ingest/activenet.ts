/**
 * Active Communities / ActiveNet (Saanich: Commonwealth Place, Gordon Head;
 * YMCA-YWCA of Vancouver Island: Westhills Y).
 *
 * The public search page loads `rest/activities/list`, a JSON POST with paging
 * in a `page_info` header. It must be sorted (by name) or pages overlap and some
 * classes never show up. Times are Victoria local time.
 *
 * Some sites (the Y) leave the list's days and times blank; the activity page
 * reads them from `rest/activity/detail/meetingandregistrationdates/<id>`.
 */
import type { Weekday } from '../../src/types.ts';
import { Session, minutesBetween, to24h } from './http.ts';
import type { RawClass, Source } from './types.ts';

interface AnActivity {
  id: number;
  name: string;
  number: string;
  days_of_week: string;
  time_range: string;
  date_range_start: string;
  date_range_end: string;
  age_min_year: number;
  age_min_month: number;
  age_max_year: number;
  age_max_month: number;
  location?: { label?: string };
  detail_url: string;
  activity_online_start_time: string;
  /** Spaces left, as text: "3". */
  openings?: string;
  /** `status_description` is "Full", "1 space(s) left", "In progress" or blank. */
  urgent_message?: { status_description?: string | null };
}

interface AnMeetings {
  headers: { response_code: string; response_message: string };
  body: {
    meeting_and_registration_dates: {
      activity_patterns: {
        beginning_date: string;
        ending_date: string;
        pattern_dates: { weekdays: string; starting_time: string; ending_time: string }[];
      }[];
      enrollment_datetimes: { first_daytime_internet: string | null }[];
    };
  };
}

/** Days, times and dates for one class, from the list or the activity's own page. */
interface AnSchedule {
  days: string;
  /** 24-hour "15:30". */
  start: string;
  end: string;
  endDate: string;
  opens?: string;
}

interface AnReply {
  headers: { response_code: string; response_message: string; page_info: { total_page: number } };
  body: { activity_items: AnActivity[] };
}

const DAY_TOKENS: Record<string, Weekday[]> = {
  mon: [0],
  tue: [1],
  wed: [2],
  thu: [3],
  fri: [4],
  sat: [5],
  sun: [6],
  weekdays: [0, 1, 2, 3, 4],
  weekend: [5, 6],
  weekends: [5, 6],
};

/** Spaces left; undefined when the site doesn't say. */
export function anSpots(a: Pick<AnActivity, 'openings' | 'urgent_message'>): number | undefined {
  if (/^full$/i.test(a.urgent_message?.status_description?.trim() ?? '')) return 0;
  return a.openings && /^\d+$/.test(a.openings.trim()) ? Number(a.openings) : undefined;
}

export function anDays(s: string): Weekday[] {
  const days = new Set<Weekday>();
  for (const token of s.toLowerCase().split(/[,\s]+/).filter(Boolean)) {
    // "Mon", "Tues", "Thursday", "Weekdays".
    const d = DAY_TOKENS[token] ?? (/^(mon|tue|wed|thu|fri|sat|sun)/.test(token) ? DAY_TOKENS[token.slice(0, 3)] : undefined);
    if (!d) throw new Error(`Unreadable days "${s}"`);
    d.forEach((x) => days.add(x));
  }
  return [...days].sort((a, b) => a - b);
}

/** Fetches every activity matching `keyword`, once per site. */
const cache = new Map<string, Promise<AnActivity[]>>();

function fetchAll(org: string, keyword: string): Promise<AnActivity[]> {
  const key = `${org}|${keyword}`;
  if (!cache.has(key)) cache.set(key, fetchUncached(org, keyword));
  return cache.get(key)!;
}

async function fetchUncached(org: string, keyword: string): Promise<AnActivity[]> {
  const http = new Session();
  const url = `https://anc.ca.apm.activecommunities.com/${org}/rest/activities/list?locale=en-US`;
  const pattern = {
    activity_search_pattern: {
      activity_keyword: keyword,
      activity_select_param: 2,
      skills: [],
      time_after_str: '',
      time_before_str: '',
      days_of_week: null,
      center_ids: [],
      open_spots: null,
      activity_id: null,
      activity_category_ids: [],
      date_before: '',
      date_after: '',
      min_age: null,
      max_age: null,
      activity_type_ids: [],
      site_ids: [],
      for_map: false,
      geographic_area_ids: [],
      season_ids: [],
      activity_department_ids: [],
      activity_other_category_ids: [],
      child_season_ids: [],
      instructor_ids: [],
      custom_price_from: '',
      custom_price_to: '',
    },
    activity_transfer_pattern: {},
  };
  const all = new Map<number, AnActivity>();
  for (let page = 1; page <= 200; page++) {
    const reply = await http.json<AnReply>(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json;charset=utf-8',
        Accept: 'application/json',
        page_info: JSON.stringify({ order_by: 'Name', page_number: page, total_records_per_page: 20 }),
      },
      body: JSON.stringify(pattern),
    });
    if (reply.headers.response_code !== '0000') throw new Error(`${org}: ${reply.headers.response_message}`);
    for (const a of reply.body.activity_items) all.set(a.id, a);
    if (page >= reply.headers.page_info.total_page) return [...all.values()];
  }
  throw new Error(`${org}: search kept paging past 200 pages`);
}

/** Reads days and times from the activity's meeting pattern, for sites whose list leaves them blank. */
async function fetchSchedule(org: string, a: AnActivity): Promise<AnSchedule> {
  const url = `https://anc.ca.apm.activecommunities.com/${org}/rest/activity/detail/meetingandregistrationdates/${a.id}?locale=en-US`;
  const reply = await new Session().json<AnMeetings>(url, { headers: { Accept: 'application/json' } });
  if (reply.headers.response_code !== '0000') throw new Error(`${org} ${a.number}: ${reply.headers.response_message}`);
  const { activity_patterns: patterns, enrollment_datetimes: enrollment } = reply.body.meeting_and_registration_dates;
  const slots = patterns.flatMap((p) => p.pattern_dates);
  const times = new Set(slots.map((d) => `${d.starting_time}-${d.ending_time}`));
  if (slots.length === 0 || times.size !== 1) throw new Error(`${org} ${a.number} "${a.name}": expected one meeting time, got ${times.size}`);
  return {
    days: slots.map((d) => d.weekdays).join(','),
    start: slots[0].starting_time.slice(0, 5),
    end: slots[0].ending_time.slice(0, 5),
    endDate: patterns.map((p) => p.ending_date).sort().at(-1)!,
    opens: enrollment[0]?.first_daytime_internet ?? undefined,
  };
}

/**
 * For a full class: whether its waitlist is open. Only the activity's own page
 * says ("Waiting List registration is open."), so this is one request per full class.
 */
export function anWaitlist(spaceMessage: string | null | undefined): boolean | undefined {
  if (!spaceMessage || !/wait/i.test(spaceMessage)) return undefined;
  return /waiting list[^.]*\bopen\b/i.test(spaceMessage);
}

async function fetchWaitlist(org: string, a: AnActivity): Promise<boolean | undefined> {
  const url = `https://anc.ca.apm.activecommunities.com/${org}/rest/activity/detail/${a.id}?locale=en-US`;
  const reply = await new Session().json<{ headers: { response_code: string; response_message: string }; body: { detail: { space_message?: string | null } } }>(url, {
    headers: { Accept: 'application/json' },
  });
  if (reply.headers.response_code !== '0000') throw new Error(`${org} ${a.number}: ${reply.headers.response_message}`);
  return anWaitlist(reply.body.detail.space_message);
}

async function scheduleOf(org: string, a: AnActivity): Promise<AnSchedule> {
  if (a.days_of_week && a.time_range && a.date_range_end) {
    const [from, to] = a.time_range.split(/\s+-\s+/);
    return { days: a.days_of_week, start: to24h(from), end: to24h(to), endDate: a.date_range_end, opens: a.activity_online_start_time || undefined };
  }
  return fetchSchedule(org, a);
}

/**
 * This pool's lesson classes whose first class falls between `from` and `to`
 * (the terms being fetched), so the per-class lookups stay few.
 */
export async function fetchActiveNet(
  poolId: string,
  source: Extract<Source, { platform: 'activenet' }>,
  from: string,
  to: string,
): Promise<RawClass[]> {
  const wanted = (await fetchAll(source.org, 'swim')).filter(
    (a) =>
      source.names.test(a.name) &&
      source.location.test(a.location?.label ?? '') &&
      a.date_range_start >= from &&
      a.date_range_start <= to,
  );
  return Promise.all(
    wanted.map(async (a): Promise<RawClass> => {
      const s = await scheduleOf(source.org, a);
      const spotsLeft = anSpots(a);
      const waitlist = spotsLeft === 0 ? await fetchWaitlist(source.org, a) : undefined;
      const noMax = a.age_max_year === 0 && a.age_max_month === 0;
      return {
        poolId,
        name: a.name,
        courseCode: a.number,
        startDate: a.date_range_start,
        endDate: s.endDate,
        days: anDays(s.days),
        start: s.start,
        durationMin: minutesBetween(s.start, s.end),
        ageMinMonths: a.age_min_year * 12 + a.age_min_month,
        // "At least 3 but less than 6": the upper bound is already exclusive.
        ageMaxMonths: noMax ? 18 * 12 : a.age_max_year * 12 + a.age_max_month,
        registrationUrl: a.detail_url.replace(/\?.*$/, ''),
        registrationOpens: s.opens ? s.opens.slice(0, 16).replace(' ', 'T') : undefined,
        spotsLeft,
        waitlist,
      };
    }),
  );
}
