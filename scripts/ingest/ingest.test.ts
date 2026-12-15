import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Pool, TermConfig } from '../../src/types.ts';
import { poolAvailability } from '../../src/logic/model.ts';
import { anDays, anSpots, anWaitlist, fetchActiveNet } from './activenet.ts';
import { buildSchedule, displayName, termFor } from './build.ts';
import { to24h } from './http.ts';
import { izAges, izDate, izWaitlist } from './intelligenz.ts';
import { pmAges, pmSpots, pmWaitlist } from './perfectmind.ts';
import type { PoolSource, RawClass } from './types.ts';

const winter: TermConfig = { id: 'winter-2027', name: 'Winter 2027', startDate: '2027-01-04', endDate: '2027-03-14' };

describe('parsing booking-site fields', () => {
  it('reads clock times', () => {
    expect(to24h('3:30 PM')).toBe('15:30');
    expect(to24h('03:30 pm')).toBe('15:30');
    expect(to24h('12:15 AM')).toBe('00:15');
    expect(to24h('Noon')).toBe('12:00');
  });

  it('treats PerfectMind ages as inclusive', () => {
    const base = { NoAgeRestriction: false };
    expect(pmAges({ ...base, MinAge: 3, MinAgeMonths: null, MaxAge: 5, MaxAgeMonths: 11 })).toEqual([36, 72]);
    expect(pmAges({ ...base, MinAge: 3, MinAgeMonths: null, MaxAge: 5, MaxAgeMonths: null })).toEqual([36, 72]);
    expect(pmAges({ ...base, MinAge: null, MinAgeMonths: 4, MaxAge: null, MaxAgeMonths: 12 })).toEqual([4, 13]);
  });

  it('reads Intelligenz dates and ages', () => {
    expect(izDate('Tue, 15-Sep-26')).toBe('2026-09-15');
    expect(izAges('1 - 2.5')).toEqual([12, 30]);
    expect(izAges('3 - 5')).toEqual([36, 72]);
    expect(izAges('4 months - 1')).toEqual([4, 24]);
  });

  it('reads how many spaces are left', () => {
    expect(pmSpots('4 spots left')).toBe(4);
    expect(pmSpots('1 spot left')).toBe(1);
    expect(pmSpots('FULL - Waitlist Available')).toBe(0);
    expect(pmSpots('Full')).toBe(0);
    expect(pmSpots('')).toBeUndefined();
    expect(pmSpots(null)).toBeUndefined();
    expect(anSpots({ openings: '3', urgent_message: { status_description: '' } })).toBe(3);
    expect(anSpots({ openings: '1', urgent_message: { status_description: '1 space(s) left' } })).toBe(1);
    expect(anSpots({ openings: '0', urgent_message: { status_description: 'Full' } })).toBe(0);
    // "Full" wins when enrolment lags the count.
    expect(anSpots({ openings: '1', urgent_message: { status_description: 'Full' } })).toBe(0);
    expect(anSpots({})).toBeUndefined();
  });

  it('reads whether a full class has a waitlist', () => {
    expect(pmWaitlist('FULL - Waitlist Available')).toBe(true);
    expect(pmWaitlist('Full')).toBe(false);
    expect(pmWaitlist('4 spots left')).toBeUndefined();
    expect(anWaitlist('Waiting List registration is open.')).toBe(true);
    expect(anWaitlist('Waiting List registration is closed.')).toBe(false);
    expect(anWaitlist(null)).toBeUndefined();
    expect(izWaitlist('Spaces Left 0 Waitlist Available Yes Classes 10')).toBe(true);
    expect(izWaitlist('Spaces Left 0 Waitlist Available No Classes 10')).toBe(false);
    expect(izWaitlist('Spaces Left 0 Classes 9 Prices')).toBe(false);
    expect(izWaitlist('Page not found')).toBeUndefined();
  });

  it('reads Active Communities day lists', () => {
    expect(anDays('Mon')).toEqual([0]);
    expect(anDays('Tue,Thu')).toEqual([1, 3]);
    expect(anDays('Weekdays')).toEqual([0, 1, 2, 3, 4]);
    expect(() => anDays('Fortnightly')).toThrow();
  });
});

describe('building the schedule', () => {
  it('tidies class names for the calendar', () => {
    expect(displayName('SCP - Swim for Life: Octopus')).toBe('Octopus');
    expect(displayName('4- Octopus')).toBe('Octopus');
    expect(displayName('Preschool 1 (Octopus) 🐙')).toBe('Preschool 1 (Octopus)');
    expect(displayName('OAK BAY SWIM 1')).toBe('Oak Bay Swim 1');
    expect(displayName('WHY Swim Lesson - Saturday 10:30am - Bobber  (3-5yrs)')).toBe('Bobber');
    expect(displayName('WHY Swim Lesson - Wednesday 6:30pm - Star 1/Star 2 (6-12yrs)')).toBe('Star 1/Star 2');
    expect(displayName('WHY Parent and Tot Swim Lesson - Wednesday 9:15am')).toBe('Parent and Tot Swim Lesson');
  });

  it('puts a class in the term its first class falls in', () => {
    expect(termFor({ startDate: '2027-01-02' }, [winter])?.id).toBe('winter-2027');
    expect(termFor({ startDate: '2027-02-07' }, [winter])?.id).toBe('winter-2027');
    expect(termFor({ startDate: '2026-09-15' }, [winter])).toBeUndefined();
  });

  const pools: Pool[] = [
    { id: 'esq', name: 'Esquimalt', shortName: 'Esq', address: 'x', lat: 48.43, lng: -123.41, website: 'https://e.example' },
    { id: 'jdf', name: 'JdF', shortName: 'JdF', address: 'x', lat: 48.44, lng: -123.47, website: 'https://j.example' },
  ];
  const sources: Record<string, PoolSource> = {
    esq: { source: { platform: 'perfectmind', host: 'e', org: '1', calendarIds: [], scheme: 'swim-for-life' }, registrationUrl: 'https://e.example/book' },
    jdf: { source: { platform: 'intelligenz', base: 'https://j', root: 'r', venue: /x/, scheme: 'west-shore' }, registrationUrl: 'https://j.example/book' },
  };
  const raw = (p: Partial<RawClass>): RawClass => ({
    poolId: 'esq',
    name: '4 - Octopus',
    courseCode: '1',
    startDate: '2027-01-04',
    endDate: '2027-03-08',
    days: [0],
    start: '15:30',
    durationMin: 30,
    ageMinMonths: 36,
    ageMaxMonths: 72,
    ...p,
  });

  it('makes one session per pool and term, skipping last term and ignored classes', () => {
    const out = buildSchedule(
      [
        raw({ courseCode: '1', registrationOpens: '2026-12-09T08:00' }),
        raw({ courseCode: '2', startDate: '2027-02-01', endDate: '2027-03-12' }),
        raw({ courseCode: '3', startDate: '2026-09-14', endDate: '2026-12-07' }),
        raw({ courseCode: '4', name: 'Private Lesson' }),
      ],
      [winter],
      pools,
      sources,
    );
    expect(out.unmapped).toEqual([]);
    expect(out.sessions).toEqual([
      {
        id: 'esq-winter-2027',
        poolId: 'esq',
        termId: 'winter-2027',
        termName: 'Winter 2027',
        name: 'Winter 2027 Swim Lessons',
        startDate: '2027-01-04',
        endDate: '2027-03-12',
        registrationOpens: '2026-12-09T08:00',
        registrationUrl: 'https://e.example/book',
      },
    ]);
    expect(out.programs.map((p) => p.id)).toEqual(['esq-1', 'esq-2']);
    expect(out.programs[0]).toMatchObject({ name: 'Octopus', levels: ['Preschool 1'], categoryId: 'preschool' });
  });

  it('prefers the registration date from terms.ts', () => {
    const term = { ...winter, pools: { esq: { registrationOpens: '2026-12-10T09:00' } } };
    const out = buildSchedule([raw({ registrationOpens: '2026-12-09T08:00' })], [term], pools, sources);
    expect(out.sessions[0].registrationOpens).toBe('2026-12-10T09:00');
  });

  it('reports names no rule knows', () => {
    const out = buildSchedule([raw({ name: 'Mermaid Academy' })], [winter], pools, sources);
    expect(out.unmapped).toEqual([{ poolId: 'esq', name: 'Mermaid Academy' }]);
    expect(out.programs).toEqual([]);
  });

  it('marks pools without classes as not posted, with the expected date when known', () => {
    const term = { ...winter, pools: { jdf: { expectedPosting: '2026-12-05' } } };
    const built = buildSchedule([raw({})], [term], pools, sources);
    const catalog = { pools, ...built, categories: [], terms: [term], levelSchemes: [], levelAliases: {} };
    expect(poolAvailability(catalog, term, 'esq')).toEqual({ posted: true });
    expect(poolAvailability(catalog, term, 'jdf')).toEqual({ posted: false, note: 'Winter 2027 schedule expected Sat, Dec 5' });
    const closed = { ...catalog, pools: [{ ...pools[0], closed: 'Closed for good' }, pools[1]] };
    expect(poolAvailability(closed, term, 'esq')).toEqual({ posted: false, note: 'Closed for good' });
  });

  it('notes schedules that go online in stages until every stage has classes', () => {
    const staged = {
      jdf: {
        expectedPosting: [
          { at: '2026-12-07T12:00', categories: ['preschool'], label: 'preschool' },
          { at: '2026-12-08T12:00', label: 'other programs' },
        ],
      },
    };
    const term = { ...winter, pools: staged };
    const catalogWith = (categoryIds: string[]) => {
      const built = buildSchedule([raw({})], [term], pools, sources);
      const session = { ...built.sessions[0], id: 'jdf-s', poolId: 'jdf' };
      const programs = categoryIds.map((categoryId, i) => ({ ...built.programs[0], id: `jdf-${i}`, sessionId: session.id, poolId: 'jdf', categoryId }));
      return { pools, sessions: [session], programs, categories: [], terms: [term], levelSchemes: [], levelAliases: {} };
    };
    expect(poolAvailability(catalogWith([]), term, 'jdf')).toEqual({
      posted: false,
      note: 'Winter 2027 schedule expected Mon, Dec 7 at 12pm (preschool), Tue, Dec 8 at 12pm (other programs)',
    });
    expect(poolAvailability(catalogWith(['preschool']), term, 'jdf')).toEqual({ posted: true, note: 'More classes expected Tue, Dec 8 at 12pm (other programs)' });
    expect(poolAvailability(catalogWith(['swimmer']), term, 'jdf')).toEqual({ posted: true, note: 'More classes expected Mon, Dec 7 at 12pm (preschool)' });
    expect(poolAvailability(catalogWith(['preschool', 'swimmer']), term, 'jdf')).toEqual({ posted: true });
  });
});

describe('Active Communities', () => {
  afterEach(() => vi.unstubAllGlobals());

  const activity = {
    age_min_year: 6,
    age_min_month: 0,
    age_max_year: 13,
    age_max_month: 0,
    location: { label: 'Langford Westhills Y' },
    detail_url: 'https://ca.apm.activecommunities.com/vancouverislandy/Activity_Search/why-swim-lesson/24828?locale=en-US',
    activity_online_start_time: '',
  };
  const list = [
    // The Y leaves days, times and the end date blank in the list.
    { ...activity, id: 24828, number: '29561', name: 'WHY Swim Lesson - Saturday 10:00am - Dolphin (6-12yrs)', days_of_week: '', time_range: '', date_range_start: '2027-01-09', date_range_end: '' },
    { ...activity, id: 1, number: '1', name: 'Westhills Y Polar Bear Swim', days_of_week: '', time_range: '', date_range_start: '2027-01-01', date_range_end: '' },
    { ...activity, id: 2, number: '2', name: 'WHY Swim Lesson - Saturday 10:00am - Otter (6-12yrs)', days_of_week: '', time_range: '', date_range_start: '2026-10-03', date_range_end: '2026-12-05' },
  ];
  const meetings = {
    headers: { response_code: '0000', response_message: 'Successful' },
    body: {
      meeting_and_registration_dates: {
        activity_patterns: [
          { beginning_date: '2027-01-09', ending_date: '2027-03-13', pattern_dates: [{ weekdays: 'Sat', starting_time: '10:00:00', ending_time: '10:30:00' }] },
        ],
        enrollment_datetimes: [{ first_daytime_internet: '2026-12-14 12:00:00' }],
      },
    },
  };

  it('reads days and times from the activity page when the list leaves them blank', async () => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      urls.push(url);
      const body = url.includes('/activities/list')
        ? { headers: { response_code: '0000', response_message: '', page_info: { total_page: 1 } }, body: { activity_items: list } }
        : meetings;
      return new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
    });
    const source = { platform: 'activenet', org: 'vancouverislandy', location: /Westhills/i, names: /^WHY\b.*\bswim lesson\b/i, scheme: 'ymca' } as const;
    const out = await fetchActiveNet('westhills-y', source, '2026-12-28', '2027-03-14');
    // Only the in-term lesson gets a meeting-dates lookup; the event and last term's class don't.
    expect(urls.filter((u) => u.includes('meetingandregistrationdates'))).toEqual([
      'https://anc.ca.apm.activecommunities.com/vancouverislandy/rest/activity/detail/meetingandregistrationdates/24828?locale=en-US',
    ]);
    expect(out).toEqual([
      {
        poolId: 'westhills-y',
        name: 'WHY Swim Lesson - Saturday 10:00am - Dolphin (6-12yrs)',
        courseCode: '29561',
        startDate: '2027-01-09',
        endDate: '2027-03-13',
        days: [5],
        start: '10:00',
        durationMin: 30,
        ageMinMonths: 72,
        ageMaxMonths: 156,
        registrationUrl: 'https://ca.apm.activecommunities.com/vancouverislandy/Activity_Search/why-swim-lesson/24828',
        registrationOpens: '2026-12-14T12:00',
      },
    ]);
  });
});
