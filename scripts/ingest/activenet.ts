/**
 * Active Communities / ActiveNet (Saanich: Commonwealth Place, Gordon Head).
 *
 * The public search page loads `rest/activities/list`, a JSON POST with paging
 * in a `page_info` header. It must be sorted (by name) or pages overlap and some
 * classes never show up. Times are Victoria local time.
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

/** Saanich prefixes its pool programs: "SCP - …" (Commonwealth Place) and "GH - …" (Gordon Head). */
const LESSON_PREFIX = /^\s*(SCP|GH)\s*-/i;

export async function fetchActiveNet(poolId: string, source: Extract<Source, { platform: 'activenet' }>): Promise<RawClass[]> {
  const out: RawClass[] = [];
  for (const a of await fetchAll(source.org, 'swim')) {
    if (!LESSON_PREFIX.test(a.name) || !source.location.test(a.location?.label ?? '')) continue;
    const [from, to] = a.time_range.split(/\s+-\s+/);
    const start = to24h(from);
    const noMax = a.age_max_year === 0 && a.age_max_month === 0;
    out.push({
      poolId,
      name: a.name,
      courseCode: a.number,
      startDate: a.date_range_start,
      endDate: a.date_range_end,
      days: anDays(a.days_of_week),
      start,
      durationMin: minutesBetween(start, to24h(to)),
      ageMinMonths: a.age_min_year * 12 + a.age_min_month,
      // "At least 3 but less than 6": the upper bound is already exclusive.
      ageMaxMonths: noMax ? 18 * 12 : a.age_max_year * 12 + a.age_max_month,
      registrationUrl: a.detail_url.replace(/\?.*$/, ''),
      registrationOpens: a.activity_online_start_time ? a.activity_online_start_time.slice(0, 16).replace(' ', 'T') : undefined,
    });
  }
  return out;
}
