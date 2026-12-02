import { describe, expect, it } from 'vitest';
import { catalog } from '../data/catalog';
import { validateCatalog } from '../data/validate';
import { isRangePainted, minParents, paintRange } from './availability';
import { lookupPostalCode } from './geo';
import { allPicksIcs, classScheduleIcs, firstClassDate, foldLine, registrationReminderIcs } from './ics';
import { formatRange } from './time';
import { group, testCatalog } from './fixtures.test-helpers';

describe('postal codes', () => {
  it('accepts full codes and three-character areas, any case or spacing', () => {
    expect(lookupPostalCode(' v8r 1a1 ')).toMatchObject({ ok: true, fsa: 'V8R' });
    expect(lookupPostalCode('V9Z')).toMatchObject({ ok: true, fsa: 'V9Z' });
  });

  it('gives a friendly message for unmapped or malformed input', () => {
    const outside = lookupPostalCode('M5V 2T6');
    expect(outside.ok).toBe(false);
    if (!outside.ok) expect(outside.message).toMatch(/isn't in Greater Victoria/);
    expect(lookupPostalCode('hello').ok).toBe(false);
    expect(lookupPostalCode('').ok).toBe(false);
  });
});

describe('painting availability', () => {
  it('paints, merges and erases ranges', () => {
    let b = paintRange([], 0, 540, 600, 1);
    b = paintRange(b, 0, 600, 660, 1);
    expect(b).toEqual([{ day: 0, start: 540, end: 660, parents: 1 }]);
    b = paintRange(b, 0, 570, 600, 2);
    expect(b).toEqual([
      { day: 0, start: 540, end: 570, parents: 1 },
      { day: 0, start: 570, end: 600, parents: 2 },
      { day: 0, start: 600, end: 660, parents: 1 },
    ]);
    b = paintRange(b, 0, 540, 660, 0);
    expect(b).toEqual([]);
  });

  it('reports the minimum parents across a range', () => {
    const b = paintRange(paintRange([], 5, 540, 600, 2), 5, 600, 630, 1);
    expect(minParents(b, 5, 540, 600, true)).toBe(2);
    expect(minParents(b, 5, 570, 630, true)).toBe(1);
    expect(minParents(b, 5, 570, 660, true)).toBe(0);
    expect(minParents(b, 5, 540, 600, false)).toBe(1);
    expect(minParents([], 3, 0, 1440, true)).toBe(2); // unpainted: two parents any time
  });

  it('knows when a range is already painted', () => {
    const b = paintRange(paintRange([], 1, 540, 570, 1), 1, 570, 600, 2);
    expect(isRangePainted(b, 1, 540, 600, 'any')).toBe(true);
    expect(isRangePainted(b, 1, 540, 600, 1)).toBe(false);
    expect(isRangePainted(b, 1, 570, 600, 2)).toBe(true);
  });
});

describe('time formatting', () => {
  it('drops the shared am/pm suffix', () => {
    expect(formatRange(990, 1020)).toBe('4:30 – 5pm');
    expect(formatRange(690, 720)).toBe('11:30am – 12pm');
  });
});

describe('.ics export', () => {
  const g = group({ name: 'Preschool 2', start: '16:30', days: [2, 4], courseCode: 'X-1' });

  it('starts the recurring schedule on the first matching class day', () => {
    // Session starts Monday Jan 4 2027; first Wed is Jan 6.
    expect(firstClassDate(g)).toBe('2027-01-06');
    const ics = classScheduleIcs(g, 'Ava', new Date('2026-11-30T12:00:00Z'));
    expect(ics).toContain('DTSTART;TZID=America/Vancouver:20270106T163000');
    expect(ics).toContain('DTEND;TZID=America/Vancouver:20270106T170000');
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=WE,FR;UNTIL=20270315T075959Z');
    expect(ics).toContain('BEGIN:VTIMEZONE');
    expect(ics.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });

  it('creates a registration reminder with alarms', () => {
    const ics = registrationReminderIcs(g, 'Ava');
    expect(ics).toContain('DTSTART;TZID=America/Vancouver:20261208T070000');
    expect(ics).toContain('TRIGGER:-PT15M');
    expect(ics).toContain('SUMMARY:Register: Preschool 2 (Ava)');
  });

  it('puts every pick and its registration reminder in one calendar', () => {
    const h = group({ name: 'Swimmer 3', start: '17:00', days: [1] });
    const ics = allPicksIcs([
      { group: g, kidName: 'Ava' },
      { group: h, kidName: 'Ben' },
    ]);
    expect(ics.match(/BEGIN:VCALENDAR/g)).toHaveLength(1);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(4);
    expect(ics).toContain('SUMMARY:Preschool 2 (Ava)');
    expect(ics).toContain('SUMMARY:Register: Swimmer 3 (Ben)');
  });

  it('folds long lines without splitting characters', () => {
    const long = `DESCRIPTION:${'é'.repeat(100)}`;
    const folded = foldLine(long);
    expect(folded.replace(/\r\n /g, '')).toBe(long);
    expect(folded.split('\r\n').every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });
});

describe('data validation', () => {
  it('accepts the embedded catalog', () => {
    expect(validateCatalog(catalog)).toEqual([]);
    expect(catalog.programs.length).toBeGreaterThan(100);
  });

  it('includes identical parallel sections in the mock data', () => {
    const keys = catalog.programs.map((p) => `${p.sessionId}|${p.name}|${p.days}|${p.start}`);
    expect(new Set(keys).size).toBeLessThan(keys.length);
  });

  it('catches broken references and bad values', () => {
    const bad = {
      ...testCatalog,
      programs: [
        {
          id: 'p',
          name: 'Bad',
          poolId: 'zzz',
          sessionId: 'a-w',
          categoryId: 'pre',
          ageMinMonths: 50,
          ageMaxMonths: 40,
          days: [],
          start: '25:00',
          durationMin: 30,
        },
      ],
    };
    const errors = validateCatalog(bad as never);
    expect(errors.join('\n')).toMatch(/unknown pool/);
    expect(errors.join('\n')).toMatch(/ageMinMonths must be below/);
    expect(errors.join('\n')).toMatch(/at least one day/);
    expect(errors.join('\n')).toMatch(/HH:MM/);
  });
});
