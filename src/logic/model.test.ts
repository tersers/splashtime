import { describe, expect, it } from 'vitest';
import type { AvailabilityBlock } from '../types';
import {
  ageInMonths,
  birthFromAge,
  buildCalendarItems,
  childDisplayName,
  comboRuns,
  deriveKid,
  groupSections,
  isAvailable,
  isCompatible,
  pairOutline,
  parentCountNeeded,
} from './model';
import { child, group, idx, prog } from './fixtures.test-helpers';

const open: AvailabilityBlock[] = [];

describe('ages', () => {
  it('measures age in whole months on a given date', () => {
    expect(ageInMonths(child({ birthYear: 2024, birthMonth: 7 }), '2027-01-04')).toBe(30);
    expect(ageInMonths(child({ birthYear: null }), '2027-01-04')).toBeNull();
  });

  it('round-trips age today into a birth month', () => {
    const b = birthFromAge(2, 3, '2026-11-30');
    expect(b).toEqual({ year: 2024, month: 8 });
    expect(ageInMonths(child({ birthYear: b.year, birthMonth: b.month }), '2026-11-30')).toBe(27);
    expect(birthFromAge(0, 11, '2026-11-30')).toEqual({ year: 2025, month: 12 });
  });

  it('falls back to Swimmer N for unnamed kids', () => {
    expect(childDisplayName(child({ name: '  ' }), 1)).toBe('Swimmer 2');
    expect(childDisplayName(child({ name: 'Ava' }), 0)).toBe('Ava');
  });
});

describe('eligibility', () => {
  const tot = prog({ name: 'Parent & Tot 3', categoryId: 'tot', levels: ['Parent & Tot 3'], ageMinMonths: 24, ageMaxMonths: 30, start: '09:30', days: [1] });
  const pre1 = prog({ name: 'Preschool 1', levels: ['Preschool 1'], ageMinMonths: 24, ageMaxMonths: 72, start: '10:00', days: [1] });
  const pre3 = prog({ name: 'Preschool 3', levels: ['Preschool 3'], ageMinMonths: 36, ageMaxMonths: 72, start: '10:30', days: [1] });
  const all = [tot, pre1, pre3];

  it('uses age on the session start date, not today', () => {
    // 29 months on Jan 4 2027 at pool A: eligible for tot (max 30, exclusive).
    const kid = deriveKid(child({ birthYear: 2024, birthMonth: 8 }), 0, all, idx);
    expect(kid.categoryOptions.map((c) => c.id)).toEqual(['tot', 'pre']);
    // Pool B's session starts later in January but in the same month, so still 29.
    const later = prog({ ...tot, id: 'x', sessionId: 'b-w', poolId: 'b' });
    expect(deriveKid(child({ birthYear: 2024, birthMonth: 8 }), 0, [later], idx).groups).toHaveLength(1);
  });

  it('offers a younger/older choice only across categories and applies it', () => {
    const base = child({ birthYear: 2024, birthMonth: 8 });
    expect(deriveKid(base, 0, all, idx).groups).toHaveLength(2);
    expect(deriveKid({ ...base, preference: 'younger' }, 0, all, idx).groups.map((g) => g.program.name)).toEqual(['Parent & Tot 3']);
    expect(deriveKid({ ...base, preference: 'older' }, 0, all, idx).groups.map((g) => g.program.name)).toEqual(['Preschool 1']);
    // Four-year-old: one category, so no choice.
    expect(deriveKid(child({ birthYear: 2022, birthMonth: 6 }), 0, all, idx).categoryOptions).toHaveLength(1);
  });

  it('offers a level filter when the chosen category spans levels', () => {
    const four = child({ birthYear: 2022, birthMonth: 6 });
    const kid = deriveKid(four, 0, all, idx);
    expect(kid.levelOptions).toEqual(['Preschool 1', 'Preschool 3']);
    expect(deriveKid({ ...four, level: 'Preschool 3' }, 0, all, idx).groups.map((g) => g.program.name)).toEqual(['Preschool 3']);
    // A stale level that no longer applies is ignored.
    expect(deriveKid({ ...four, level: 'Swimmer 2' }, 0, all, idx).groups).toHaveLength(2);
  });

  it('groups identical parallel sections', () => {
    const a = prog({ name: 'Preschool 2', start: '16:00', days: [0, 2] });
    const b = prog({ name: 'Preschool 2', start: '16:00', days: [2, 0] });
    const c = prog({ name: 'Preschool 2', start: '16:30', days: [0, 2] });
    const groups = groupSections([a, b, c], idx);
    expect(groups.map((g) => g.sections.length)).toEqual([2, 1]);
  });
});

describe('parent count question', () => {
  const k = (piw: boolean) => deriveKid(child(), 0, [prog({ categoryId: piw ? 'tot' : 'pre', ageMinMonths: 0, ageMaxMonths: 200, start: '09:00', days: [0] })], idx);

  it('is only asked with 2+ kids and (parent-in-water or 2+ pools)', () => {
    expect(parentCountNeeded([k(true)], 3)).toBe(false);
    expect(parentCountNeeded([k(false), k(false)], 1)).toBe(false);
    expect(parentCountNeeded([k(true), k(false)], 1)).toBe(true);
    expect(parentCountNeeded([k(false), k(false)], 2)).toBe(true);
  });
});

describe('combo outlines', () => {
  it('treats back-to-back (0-minute gap) and ≤30 minutes as a combo', () => {
    expect(pairOutline(group({ start: '09:00', days: [5] }), group({ start: '09:30', days: [5] }), open, false)).toBe('combo');
    expect(pairOutline(group({ start: '09:00', days: [5] }), group({ start: '10:00', days: [5] }), open, false)).toBe('combo');
  });

  it('treats a 31–60 minute gap as near', () => {
    expect(pairOutline(group({ start: '09:00', days: [5] }), group({ start: '10:01', days: [5] }), open, false)).toBe('near');
    expect(pairOutline(group({ start: '09:00', days: [5] }), group({ start: '10:30', days: [5] }), open, false)).toBe('near');
    expect(pairOutline(group({ start: '09:00', days: [5] }), group({ start: '10:31', days: [5] }), open, false)).toBeNull();
  });

  it('never outlines across pools or different days', () => {
    expect(pairOutline(group({ start: '09:00', days: [5] }), group({ start: '09:30', days: [5], poolId: 'b', sessionId: 'b-w' }), open, false)).toBeNull();
    expect(pairOutline(group({ start: '09:00', days: [5] }), group({ start: '09:30', days: [6] }), open, false)).toBeNull();
  });

  it('outlines simultaneous classes only with enough parents', () => {
    const tot = (s: string) => group({ start: s, days: [5], categoryId: 'tot' });
    const pre = group({ start: '09:00', days: [5] });
    expect(pairOutline(pre, group({ start: '09:15', days: [5] }), open, false)).toBe('combo');
    // One parent-in-water class: 1 parent is enough.
    expect(pairOutline(tot('09:00'), pre, open, false)).toBe('combo');
    // Two parent-in-water classes at once need 2 parents.
    expect(pairOutline(tot('09:00'), tot('09:00'), open, false)).toBeNull();
    const two: AvailabilityBlock[] = [{ day: 5, start: 480, end: 600, parents: 2 }];
    expect(pairOutline(tot('09:00'), tot('09:00'), two, true)).toBe('combo');
    // When the parent count isn't asked, every block counts as 1 parent.
    expect(pairOutline(tot('09:00'), tot('09:00'), two, false)).toBeNull();
  });

  it('prefers the prominent outline and skips same-kid pairs', () => {
    const kidA = deriveKid(child(), 0, [], idx);
    const kidB = deriveKid(child(), 1, [], idx);
    kidA.groups = [group({ start: '09:00', days: [5] })];
    kidB.groups = [group({ start: '09:30', days: [5] }), group({ start: '10:15', days: [5] }), group({ start: '12:00', days: [5] })];
    const items = buildCalendarItems([kidA, kidB], {}, open, false);
    expect(items.map((i) => i.outline)).toEqual(['combo', 'combo', 'near', null]);
  });

  it('measures combos against a kid’s selection once they have one', () => {
    const kidA = deriveKid(child(), 0, [], idx);
    const kidB = deriveKid(child(), 1, [], idx);
    kidA.groups = [group({ start: '09:00', days: [5] }), group({ start: '15:00', days: [5] })];
    kidB.groups = [group({ start: '09:30', days: [5] }), group({ start: '15:30', days: [5] })];
    const items = buildCalendarItems([kidA, kidB], { [kidA.child.id]: kidA.groups[0].key }, open, false);
    const byStart = (kid: string, start: number) => items.find((i) => i.kid.child.id === kid && i.group.start === start)!;
    expect(byStart(kidB.child.id, 570).outline).toBe('combo');
    expect(byStart(kidB.child.id, 930).outline).toBeNull();
    // Kid A's other options no longer pair up: only the selection does.
    expect(byStart(kidA.child.id, 900).outline).toBeNull();
  });

  it('tracks outlines and combo partners per day', () => {
    const kidA = deriveKid(child(), 0, [], idx);
    const kidB = deriveKid(child(), 1, [], idx);
    // Mon/Wed class for A; B has a Mon-only class right after it.
    kidA.groups = [group({ start: '16:00', days: [0, 2] })];
    kidB.groups = [group({ start: '16:30', days: [0] })];
    const [a, b] = buildCalendarItems([kidA, kidB], {}, open, false);
    expect(a.outline).toBe('combo');
    expect(a.dayOutline).toEqual({ 0: 'combo' });
    expect(a.comboPartners).toEqual({ 0: [b.key] });
    expect(b.comboPartners).toEqual({ 0: [a.key] });
  });
});

describe('combo runs', () => {
  it('joins chained combos into one run and leaves the rest alone', () => {
    const kidA = deriveKid(child(), 0, [], idx);
    const kidB = deriveKid(child(), 1, [], idx);
    // A 9:00 – B 9:30 – A 10:00 chain; B 13:00 stands alone; B at pool B never joins.
    kidA.groups = [group({ start: '09:00', days: [5] }), group({ start: '10:00', days: [5] })];
    kidB.groups = [
      group({ start: '09:30', days: [5] }),
      group({ start: '13:00', days: [5] }),
      group({ start: '09:30', days: [5], poolId: 'b', sessionId: 'b-w' }),
    ];
    const items = buildCalendarItems([kidA, kidB], {}, open, false);
    const runs = comboRuns(items, 5).map((r) => r.map((i) => i.group.start).sort((x, y) => x - y));
    expect(runs).toContainEqual([540, 570, 600]);
    expect(runs).toContainEqual([780]);
    expect(runs).toContainEqual([570]);
    expect(runs).toHaveLength(3);
    // Nothing runs on a day the classes don't meet.
    expect(comboRuns(items.filter((i) => i.group.days.includes(0)), 0)).toEqual([]);
  });
});

describe('availability', () => {
  it('counts everything as open before painting', () => {
    expect(isAvailable(group({ start: '06:00', days: [0, 6] }), [], false)).toBe(true);
  });

  it('requires every day of the class to be painted', () => {
    const blocks: AvailabilityBlock[] = [{ day: 0, start: 960, end: 1020, parents: 1 }];
    expect(isAvailable(group({ start: '16:00', days: [0] }), blocks, false)).toBe(true);
    expect(isAvailable(group({ start: '16:00', days: [0, 2] }), blocks, false)).toBe(false);
    expect(isAvailable(group({ start: '16:45', days: [0] }), blocks, false)).toBe(false);
  });
});

describe('compatibility with selections', () => {
  const blocks2: AvailabilityBlock[] = [{ day: 5, start: 480, end: 720, parents: 2 }];

  it('allows non-overlapping classes regardless of pool', () => {
    const sel = group({ start: '09:00', days: [5] });
    expect(isCompatible(group({ start: '09:30', days: [5], poolId: 'b', sessionId: 'b-w' }), [sel], open, false)).toBe(true);
  });

  it('needs one parent per pool for overlapping classes at different pools', () => {
    const sel = group({ start: '09:00', days: [5] });
    const other = group({ start: '09:15', days: [5], poolId: 'b', sessionId: 'b-w' });
    expect(isCompatible(other, [sel], open, false)).toBe(false);
    expect(isCompatible(other, [sel], blocks2, true)).toBe(true);
  });

  it('adds parents for extra parent-in-water kids at the same pool', () => {
    const tot = group({ start: '09:00', days: [5], categoryId: 'tot' });
    expect(isCompatible(group({ start: '09:00', days: [5] }), [tot], open, false)).toBe(true);
    expect(isCompatible(group({ start: '09:00', days: [5], categoryId: 'tot' }), [tot], open, false)).toBe(false);
    expect(isCompatible(group({ start: '09:00', days: [5], categoryId: 'tot' }), [tot], blocks2, true)).toBe(true);
    // Parent-in-water at a second pool needs a third parent.
    const totB = group({ start: '09:00', days: [5], categoryId: 'tot', poolId: 'b', sessionId: 'b-w' });
    expect(isCompatible(totB, [tot, group({ start: '09:00', days: [5], categoryId: 'tot' })], blocks2, true)).toBe(false);
  });

  it('dims conflicting classes for other kids only', () => {
    const kidA = deriveKid(child(), 0, [], idx);
    const kidB = deriveKid(child(), 1, [], idx);
    kidA.groups = [group({ start: '09:00', days: [5] }), group({ start: '09:15', days: [5], poolId: 'b', sessionId: 'b-w' })];
    kidB.groups = [group({ start: '09:15', days: [5], poolId: 'b', sessionId: 'b-w' }), group({ start: '09:00', days: [5] })];
    const items = buildCalendarItems([kidA, kidB], { [kidA.child.id]: kidA.groups[0].key }, open, false);
    expect(items.map((i) => i.compatible)).toEqual([true, true, false, true]);
  });
});
