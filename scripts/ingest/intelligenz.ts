/**
 * Intelligenz (West Shore Parks & Recreation: Juan de Fuca).
 *
 * No JSON here: the course lists are server-rendered pages under
 * `public/category/browse/<slug>`. We crawl the swim-lesson category tree from
 * its root, because the season sub-categories are irregular (the `_fall_` slug
 * once held Winter's label), and trust each course's own dates instead. A
 * course's detail page gives the ages and when enrollment opens, which the
 * lists leave out; one detail page per class name and start month covers it.
 */
import type { Weekday } from '../../src/types.ts';
import { Session, htmlText, minutesBetween, parsePrice, to24h } from './http.ts';
import type { RawClass, Source } from './types.ts';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

/** Categories under the root that aren't kids' group lessons. */
const SKIP_CATEGORY = /pri-|_adu|home/;

/** "Tue, 15-Sep-26" → "2026-09-15". */
export function izDate(s: string): string {
  const m = /(\d{1,2})-([A-Za-z]{3})-(\d{2,4})/.exec(s);
  const month = m ? MONTHS.indexOf(m[2].toLowerCase()) : -1;
  if (!m || month < 0) throw new Error(`Unreadable date "${s}"`);
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  return `${year}-${String(month + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

/**
 * "Ages 1 - 2.5" (years) → [12, 30]. Whole-year upper bounds include that whole
 * year ("3 - 5" admits a 5½-year-old); a fractional one is where it stops.
 */
export function izAges(s: string): [number, number] {
  const m = /(\d+(?:\.\d+)?)\s*(months?|mos?)?\s*(?:-|to)\s*(\d+(?:\.\d+)?)\s*(months?|mos?)?/i.exec(s);
  if (!m) throw new Error(`Unreadable ages "${s}"`);
  const months = (n: string, unit: string | undefined) => (unit ? Number(n) : Number(n) * 12);
  const min = Math.round(months(m[1], m[2]));
  const maxRaw = months(m[3], m[4]);
  const max = m[4] ? maxRaw + 1 : Number.isInteger(Number(m[3])) ? maxRaw + 12 : maxRaw;
  return [min, Math.round(max)];
}

interface ListedCourse {
  id: string;
  name: string;
  price?: number;
  /** The card's "Spaces" badge; 0 means full. */
  spaces?: number;
  startDate: string;
  endDate: string;
  rows: { day: Weekday; start: string; end: string; venue: string }[];
}

function parseCourses(html: string): ListedCourse[] {
  const out: ListedCourse[] = [];
  for (const block of html.split('<h4 class="card-title">').slice(1)) {
    const badge = (cls: string) => htmlText(new RegExp(`${cls}[\\s\\S]*?badge-value[^>]*>([^<]*)`).exec(block)?.[1] ?? '');
    const id = badge('d-id');
    if (!/^\d+$/.test(id)) continue;
    const tbody = block.slice(block.indexOf('<tbody>'), block.indexOf('</tbody>'));
    const rows = [...tbody.matchAll(/<tr>([\s\S]*?)<\/tr>/g)]
      .map((r) => [...r[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => htmlText(c[1])))
      .filter((cells) => cells.length >= 3)
      .map((cells) => {
        const day = DAYS.indexOf(cells[0].toLowerCase());
        if (day < 0) throw new Error(`Course ${id}: unreadable day "${cells[0]}"`);
        return { day: day as Weekday, start: to24h(cells[1]), end: to24h(cells[2]), venue: cells[cells.length - 1] };
      });
    out.push({
      id,
      name: htmlText(block.slice(0, block.indexOf('</h4>'))),
      price: parsePrice(badge('d-price')),
      spaces: /^\d+$/.test(badge('d-spaces')) ? Number(badge('d-spaces')) : undefined,
      startDate: izDate(badge('d-start')),
      endDate: izDate(badge('d-end')),
      rows,
    });
  }
  return out;
}

/** Page 2 onwards: the pager re-posts the page's own hidden form with a page number. */
async function laterPages(http: Session, origin: string, html: string): Promise<string[]> {
  const pages = [...html.matchAll(/data-page="(\d+)"/g)].map((m) => Number(m[1]));
  const last = Math.max(1, ...pages);
  const form = /<div class="pager-post-mode">\s*<form method="post" action="([^"]+)">([\s\S]*?)<\/form>/.exec(html);
  if (last === 1 || !form) return [];
  const out: string[] = [];
  for (let page = 2; page <= last; page++) {
    const body = new URLSearchParams();
    for (const input of form[2].matchAll(/<input\b([^>]*)>/g)) {
      const name = /name="([^"]+)"/.exec(input[1])?.[1];
      if (name) body.append(name, name === 'Page' ? String(page) : (/value="([^"]*)"/.exec(input[1])?.[1] ?? ''));
    }
    out.push(
      await http.text(origin + form[1].replace(/&amp;/g, '&'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      }),
    );
  }
  return out;
}

async function crawl(base: string, root: string): Promise<ListedCourse[]> {
  const origin = new URL(base).origin;
  const path = new URL(base).pathname;
  const http = new Session();
  const seen = new Set<string>();
  const courses = new Map<string, ListedCourse>();
  const queue = [root];
  while (queue.length > 0) {
    const slug = queue.shift()!;
    if (seen.has(slug)) continue;
    seen.add(slug);
    const html = await http.text(`${base}/public/category/browse/${slug}`);
    const linkPattern = new RegExp(`${path}/public/category/browse/(${root}_[a-z0-9_-]+)"`, 'gi');
    for (const m of html.matchAll(linkPattern)) if (!SKIP_CATEGORY.test(m[1])) queue.push(m[1]);
    for (const page of [html, ...(await laterPages(http, origin, html))]) {
      for (const c of parseCourses(page)) courses.set(c.id, c);
    }
  }
  return [...courses.values()];
}

interface Details {
  ages: [number, number];
  enrollmentOpens?: string;
}

async function details(base: string, courseId: string): Promise<Details> {
  const text = htmlText(await new Session().text(`${base}/public/booking/CourseDetails/${courseId}`));
  const ages = /\bAges\s+([\d.]+\s*(?:months?|mos?)?\s*(?:-|to)\s*[\d.]+\s*(?:months?|mos?)?)/i.exec(text);
  if (!ages) throw new Error(`Course ${courseId}: no ages on its detail page`);
  const opens = /Enrollment Dates From \w+, (\d{1,2}-\w{3}-\d{2,4}) (\d{1,2}:\d{2} [AP]M)/i.exec(text);
  return { ages: izAges(ages[1]), enrollmentOpens: opens ? `${izDate(opens[1])}T${to24h(opens[2])}` : undefined };
}

/**
 * "Waitlist Available Yes" on a course's own page; the lists leave it out. A
 * course with no waitlist row ("This course is not currently bookable") has none.
 */
export function izWaitlist(detailText: string): boolean | undefined {
  const m = /Waitlist Available\s+(Yes|No)\b/i.exec(detailText);
  if (m) return m[1].toLowerCase() === 'yes';
  return /Spaces Left\s+\d/i.test(detailText) ? false : undefined;
}

async function waitlistOf(base: string, courseId: string): Promise<boolean | undefined> {
  return izWaitlist(htmlText(await new Session().text(`${base}/public/booking/CourseDetails/${courseId}`)));
}

const crawls = new Map<string, Promise<ListedCourse[]>>();

export async function fetchIntelligenz(poolId: string, source: Extract<Source, { platform: 'intelligenz' }>): Promise<RawClass[]> {
  const key = `${source.base}|${source.root}`;
  if (!crawls.has(key)) crawls.set(key, crawl(source.base, source.root));
  const listed = (await crawls.get(key)!).filter((c) => c.rows.length > 0 && c.rows.every((r) => source.venue.test(r.venue)));

  // Ages and enrollment dates are the same for every section of a class in a season.
  const detailFor = new Map<string, Promise<Details>>();
  const out: RawClass[] = [];
  for (const c of listed) {
    const k = `${c.name}|${c.startDate.slice(0, 7)}`;
    if (!detailFor.has(k)) detailFor.set(k, details(source.base, c.id));
    const d = await detailFor.get(k)!;
    const first = c.rows[0];
    if (c.rows.some((r) => r.start !== first.start || r.end !== first.end)) {
      throw new Error(`Course ${c.id} (${c.name}) meets at different times on different days`);
    }
    out.push({
      poolId,
      name: c.name,
      courseCode: c.id,
      startDate: c.startDate,
      endDate: c.endDate,
      days: [...new Set(c.rows.map((r) => r.day))].sort((a, b) => a - b),
      start: first.start,
      durationMin: minutesBetween(first.start, first.end),
      ageMinMonths: d.ages[0],
      ageMaxMonths: d.ages[1],
      price: c.price,
      registrationUrl: `${source.base}/public/booking/CourseDetails/${c.id}`,
      registrationOpens: d.enrollmentOpens,
      spotsLeft: c.spaces,
      waitlist: c.spaces === 0 ? await waitlistOf(source.base, c.id) : undefined,
    });
  }
  return out;
}
