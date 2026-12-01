import { describe, expect, it } from 'vitest';
import type { Pool, TermConfig } from '../../src/types.ts';
import { poolAvailability } from '../../src/logic/model.ts';
import { anDays } from './activenet.ts';
import { buildSchedule, displayName, termFor } from './build.ts';
import { to24h } from './http.ts';
import { izAges, izDate } from './intelligenz.ts';
import { pmAges } from './perfectmind.ts';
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
    const catalog = { pools, ...built, categories: [], terms: [term], levelOrder: [] };
    expect(poolAvailability(catalog, term, 'esq')).toEqual({ posted: true });
    expect(poolAvailability(catalog, term, 'jdf')).toEqual({ posted: false, note: 'Winter 2027 schedule expected Sat, Dec 5' });
    const closed = { ...catalog, pools: [{ ...pools[0], closed: 'Closed for good' }, pools[1]] };
    expect(poolAvailability(closed, term, 'esq')).toEqual({ posted: false, note: 'Closed for good' });
  });
});
