import { describe, expect, it } from 'vitest';
import type { AvailabilityBlock } from '../types';
import {
  ageInMonths,
  birthFromAge,
  buildCalendarItems,
  childDisplayName,
  comboRuns,
  deriveKid,
  formatAgeRange,
  groupSections,
  levelSections,
  adultsNeeded,
  isAvailable,
  needsSupervision,
  isCompatible,
  pairOutline,
  pairOutlineOnDay,
  parentCountNeeded,
} from './model';
import { child, group, idx, prog } from './fixtures.test-helpers';
import type { ClassGroup, KidInfo } from './model';

/** One parent free all week (unpainted time counts as two). */
const one: AvailabilityBlock[] = ([0, 1, 2, 3, 4, 5, 6] as const).map((day) => ({ day, start: 0, end: 1440, parents: 1 }));
const open: AvailabilityBlock[] = [];

/** Pair outline for two different kids. */
const po = (a: ClassGroup, b: ClassGroup, blocks: AvailabilityBlock[], countParents: boolean) =>
  pairOutline({ kidId: 'x', group: a }, { kidId: 'y', group: b }, blocks, countParents);
/** Compatibility where every class is a different kid's. */
const ic = (g: ClassGroup, selected: ClassGroup[], blocks: AvailabilityBlock[], countParents: boolean) =>
  isCompatible({ kidId: 'g', group: g }, selected.map((s, i) => ({ kidId: `s${i}`, group: s })), blocks, countParents);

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
    expect(deriveKid(child({ birthYear: 2024, birthMonth: 8 }), 0, [tot], idx).groups).toHaveLength(1);
    // 30 months on Feb 1 would be too old, but the session starts in January.
    expect(deriveKid(child({ birthYear: 2024, birthMonth: 7 }), 0, [tot], idx).groups).toHaveLength(0);
    // Pool B's session starts later in January but in the same month, so still 29.
    const later = prog({ ...tot, id: 'x', sessionId: 'b-w', poolId: 'b' });
    expect(deriveKid(child({ birthYear: 2024, birthMonth: 8 }), 0, [later], idx).groups).toHaveLength(1);
  });

  it('needs a level when the age fits more than one level of a scheme', () => {
    // 29 months fits Parent & Tot 3 and Preschool 1: no classes until a level is picked.
    const kid = deriveKid(child({ birthYear: 2024, birthMonth: 8 }), 0, all, idx);
    expect(kid.needsLevel).toBe(true);
    expect(kid.groups).toHaveLength(0);
    expect(kid.categoryOptions).toHaveLength(0);
    expect([...kid.levelsForAge!]).toEqual(['Parent & Tot 3', 'Preschool 1']);
    // Same with Preschool 1 and 3 for a four-year-old.
    expect(deriveKid(child({ birthYear: 2022, birthMonth: 6 }), 0, all, idx).needsLevel).toBe(true);
    // Picking one settles it.
    const picked = deriveKid(child({ birthYear: 2024, birthMonth: 8, level: 'Preschool 1' }), 0, all, idx);
    expect(picked.needsLevel).toBe(false);
    expect(picked.groups.map((g) => g.program.name)).toEqual(['Preschool 1']);
  });

  it('age alone is enough when it fits one level, even across several classes', () => {
    const pre1Later = prog({ ...pre1, id: 'later', start: '17:00', days: [3] });
    const kid = deriveKid(child({ birthYear: 2022, birthMonth: 6 }), 0, [pre1, pre1Later], idx);
    expect(kid.needsLevel).toBe(false);
    expect(kid.groups).toHaveLength(2);
  });

  it('counts levels per scheme, so one level at each of two schemes needs none', () => {
    const tadpole = prog({ name: 'Tadpole', levels: ['Tadpole'], poolId: 'b', sessionId: 'b-w', ageMinMonths: 24, ageMaxMonths: 36, start: '09:00', days: [5] });
    const kid = deriveKid(child({ birthYear: 2024, birthMonth: 8 }), 0, [tot, tadpole], idx);
    expect(kid.needsLevel).toBe(false);
    expect(kid.groups.map((g) => g.program.name)).toEqual(['Parent & Tot 3', 'Tadpole']);
  });

  it('offers a younger/older choice only across categories and applies it', () => {
    // Parent & Tot 3 at A and Tadpole (preschool) at B: one level per scheme, two categories.
    const tadpole = prog({ name: 'Tadpole', levels: ['Tadpole'], poolId: 'b', sessionId: 'b-w', ageMinMonths: 24, ageMaxMonths: 36, start: '09:00', days: [5] });
    const both = [tot, tadpole];
    const base = child({ birthYear: 2024, birthMonth: 8 });
    expect(deriveKid(base, 0, both, idx).categoryOptions.map((c) => c.id)).toEqual(['tot', 'pre']);
    expect(deriveKid({ ...base, preference: 'younger' }, 0, both, idx).groups.map((g) => g.program.name)).toEqual(['Parent & Tot 3']);
    expect(deriveKid({ ...base, preference: 'older' }, 0, both, idx).groups.map((g) => g.program.name)).toEqual(['Tadpole']);
    // One category, so no choice.
    expect(deriveKid(child({ birthYear: 2022, birthMonth: 6 }), 0, [pre1], idx).categoryOptions).toHaveLength(1);
  });

  it('shows a picked level at every pool without an age', () => {
    const atB = prog({ name: 'Preschool 3', levels: ['Preschool 3'], poolId: 'b', sessionId: 'b-w', ageMinMonths: 36, ageMaxMonths: 72, start: '11:00', days: [5] });
    const kid = deriveKid(child({ birthYear: null, birthMonth: null, level: 'Preschool 3' }), 0, [...all, atB], idx);
    expect(kid.hasAge).toBe(false);
    expect(kid.hasLevel).toBe(true);
    expect(kid.levelsForAge).toBeNull();
    expect(kid.groups.map((g) => g.pool.id)).toEqual(['a', 'b']);
  });

  it('with an age and a level, shows classes that fit both', () => {
    const four = child({ birthYear: 2022, birthMonth: 6 });
    expect(deriveKid({ ...four, level: 'Preschool 3' }, 0, all, idx).groups.map((g) => g.program.name)).toEqual(['Preschool 3']);
    // 29 months: Preschool 3 starts at 36, so nothing fits both.
    const young = deriveKid(child({ birthYear: 2024, birthMonth: 8, level: 'Preschool 3' }), 0, all, idx);
    expect(young.hasLevel).toBe(true);
    expect(young.groups).toHaveLength(0);
    expect([...young.levelsForAge!]).toEqual(['Parent & Tot 3', 'Preschool 1']);
  });

  it('a level settles the category, so there is no younger/older choice', () => {
    const kid = deriveKid(child({ birthYear: 2024, birthMonth: 8, level: 'Preschool 1' }), 0, all, idx);
    expect(kid.categoryOptions.map((c) => c.id)).toEqual(['pre']);
    expect(kid.groups.map((g) => g.program.name)).toEqual(['Preschool 1']);
  });

  it('ignores a level none of the candidate classes teach', () => {
    const four = child({ birthYear: 2022, birthMonth: 6, level: 'Swimmer 2' });
    const kid = deriveKid(four, 0, [pre1], idx);
    expect(kid.hasLevel).toBe(false);
    expect(kid.groups).toHaveLength(1);
    // Ignored, so an age that fits several levels still needs one.
    expect(deriveKid(four, 0, all, idx).needsLevel).toBe(true);
    // With no age either, nothing shows.
    expect(deriveKid({ ...four, birthYear: null }, 0, all, idx).groups).toHaveLength(0);
  });

  it('lists levels by scheme, in teaching order, with the pools that teach each', () => {
    const tadpole = prog({ name: 'Tadpole', levels: ['Tadpole'], poolId: 'b', sessionId: 'b-w', start: '09:00', days: [5] });
    const pre1AtB = prog({ ...pre1, id: 'pre1b', poolId: 'b', sessionId: 'b-w' });
    const sections = levelSections([pre3, tadpole, pre1, tot, pre1AtB], idx);
    expect(sections).toEqual([
      {
        id: 'sfl',
        name: 'Swim for Life',
        poolNames: ['A', 'B'],
        options: [
          { level: 'Parent & Tot 3', poolNames: ['A'], ageMinMonths: 24, ageMaxMonths: 30 },
          { level: 'Preschool 1', alias: 'Octopus', poolNames: ['A', 'B'], ageMinMonths: 24, ageMaxMonths: 72 },
          { level: 'Preschool 3', poolNames: ['A'], ageMinMonths: 36, ageMaxMonths: 72 },
        ],
      },
      { id: 'ob', name: 'Oak Bay', poolNames: ['B'], options: [{ level: 'Tadpole', poolNames: ['B'], ageMinMonths: 24, ageMaxMonths: 72 }] },
    ]);
  });

  it("spans each level's ages across pools", () => {
    const young = prog({ ...pre3, id: 'y', poolId: 'b', sessionId: 'b-w', ageMinMonths: 30, ageMaxMonths: 60 });
    const [sfl] = levelSections([pre3, young], idx);
    expect(sfl.options[0]).toMatchObject({ level: 'Preschool 3', ageMinMonths: 30, ageMaxMonths: 72 });
  });

  it('prints age ranges the way rec guides do', () => {
    expect(formatAgeRange(4, 13)).toBe('4–12 mo');
    expect(formatAgeRange(4, 24)).toBe('4–24 mo');
    expect(formatAgeRange(24, 36)).toBe('2 yrs');
    expect(formatAgeRange(36, 72)).toBe('3–5 yrs');
    expect(formatAgeRange(36, 73)).toBe('3–5 yrs');
    expect(formatAgeRange(60, 167)).toBe('5–13 yrs');
    expect(formatAgeRange(4, 48)).toBe('4 mo–3 yrs');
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
    expect(po(group({ start: '09:00', days: [5] }), group({ start: '09:30', days: [5] }), open, false)).toBe('combo');
    expect(po(group({ start: '09:00', days: [5] }), group({ start: '10:00', days: [5] }), open, false)).toBe('combo');
  });

  it('treats a 31–60 minute gap as near', () => {
    expect(po(group({ start: '09:00', days: [5] }), group({ start: '10:01', days: [5] }), open, false)).toBe('near');
    expect(po(group({ start: '09:00', days: [5] }), group({ start: '10:30', days: [5] }), open, false)).toBe('near');
    expect(po(group({ start: '09:00', days: [5] }), group({ start: '10:31', days: [5] }), open, false)).toBeNull();
  });

  it('never outlines across pools or different days', () => {
    expect(po(group({ start: '09:00', days: [5] }), group({ start: '09:30', days: [5], poolId: 'b', sessionId: 'b-w' }), open, false)).toBeNull();
    expect(po(group({ start: '09:00', days: [5] }), group({ start: '09:30', days: [6] }), open, false)).toBeNull();
  });

  it('outlines simultaneous classes only with enough parents', () => {
    const tot = (s: string) => group({ start: s, days: [5], categoryId: 'tot' });
    const pre = group({ start: '09:00', days: [5] });
    expect(po(pre, group({ start: '09:15', days: [5] }), open, false)).toBe('combo');
    // One parent-in-water class: 1 parent is enough.
    expect(po(tot('09:00'), pre, open, false)).toBe('combo');
    // Two parent-in-water classes at once need 2 parents.
    expect(po(tot('09:00'), tot('09:00'), one, true)).toBeNull();
    const two: AvailabilityBlock[] = [{ day: 5, start: 480, end: 600, parents: 2 }];
    expect(po(tot('09:00'), tot('09:00'), two, true)).toBe('combo');
    // When the parent count isn't asked, every block counts as 1 parent.
    expect(po(tot('09:00'), tot('09:00'), two, false)).toBeNull();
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
    expect(ic(group({ start: '09:30', days: [5], poolId: 'b', sessionId: 'b-w' }), [sel], open, false)).toBe(true);
  });

  it('needs one parent per pool for overlapping classes at different pools', () => {
    const sel = group({ start: '09:00', days: [5] });
    const other = group({ start: '09:15', days: [5], poolId: 'b', sessionId: 'b-w' });
    expect(ic(other, [sel], one, true)).toBe(false);
    expect(ic(other, [sel], blocks2, true)).toBe(true);
  });

  it('adds parents for extra parent-in-water kids at the same pool', () => {
    const tot = group({ start: '09:00', days: [5], categoryId: 'tot' });
    expect(ic(group({ start: '09:00', days: [5] }), [tot], open, false)).toBe(true);
    expect(ic(group({ start: '09:00', days: [5], categoryId: 'tot' }), [tot], one, true)).toBe(false);
    expect(ic(group({ start: '09:00', days: [5], categoryId: 'tot' }), [tot], blocks2, true)).toBe(true);
    // Parent-in-water at a second pool needs a third parent.
    const totB = group({ start: '09:00', days: [5], categoryId: 'tot', poolId: 'b', sessionId: 'b-w' });
    expect(ic(totB, [tot, group({ start: '09:00', days: [5], categoryId: 'tot' })], blocks2, true)).toBe(false);
  });

  it('dims conflicting classes for other kids only', () => {
    const kidA = deriveKid(child(), 0, [], idx);
    const kidB = deriveKid(child(), 1, [], idx);
    kidA.groups = [group({ start: '09:00', days: [5] }), group({ start: '09:15', days: [5], poolId: 'b', sessionId: 'b-w' })];
    kidB.groups = [group({ start: '09:15', days: [5], poolId: 'b', sessionId: 'b-w' }), group({ start: '09:00', days: [5] })];
    const items = buildCalendarItems([kidA, kidB], { [kidA.child.id]: kidA.groups[0].key }, one, true);
    expect(items.map((i) => i.compatible)).toEqual([true, true, false, true]);
  });
});

describe('supervision out of the water', () => {
  const kid = (i: number, p: Parameters<typeof child>[0] = {}) => deriveKid(child({ needsSupervision: true, ...p }), i, [], idx);
  const tot = (start: string, more: Parameters<typeof group>[0] | object = {}) =>
    group({ start, days: [5], categoryId: 'tot', ...more });
  const pre = (start: string, more: Parameters<typeof group>[0] | object = {}) => group({ start, days: [5], ...more });
  const at = (items: ReturnType<typeof buildCalendarItems>, k: KidInfo) => items.find((i) => i.kid.child.id === k.child.id)!;

  it('defaults to on under 8, follows the parent\'s choice, and is off without an age', () => {
    const today = '2026-12-01';
    expect(needsSupervision(child({ birthYear: 2019, birthMonth: 1 }), today)).toBe(true);
    expect(needsSupervision(child({ birthYear: 2018, birthMonth: 12 }), today)).toBe(false);
    expect(needsSupervision(child({ birthYear: 2016, needsSupervision: true }), today)).toBe(true);
    expect(needsSupervision(child({ birthYear: 2024, needsSupervision: false }), today)).toBe(false);
    expect(needsSupervision(child({ birthYear: null, birthMonth: null }), today)).toBe(false);
  });

  it('counts parents in the water plus one for kids waiting, unless a parent is on deck', () => {
    const [ava, ben, cleo] = [kid(0), kid(1), kid(2)];
    const s = (k: KidInfo, g: ClassGroup) => ({ kidId: k.child.id, group: g });
    const fam = [ava, ben, cleo];
    expect(adultsNeeded([s(ava, tot('09:00'))], [ava])).toBe(1);
    expect(adultsNeeded([s(ava, tot('09:00'))], [ava, ben])).toBe(2);
    expect(adultsNeeded([s(ben, pre('09:00'))], [ava, ben])).toBe(1);
    expect(adultsNeeded([s(ava, tot('09:00')), s(ben, pre('09:00'))], [ava, ben])).toBe(1);
    expect(adultsNeeded([s(ava, tot('09:00')), s(ben, tot('09:00'))], [ava, ben])).toBe(2);
    expect(adultsNeeded([s(ava, tot('09:00')), s(ben, pre('09:00'))], fam)).toBe(2);
    expect(adultsNeeded([s(ben, pre('09:00')), s(cleo, pre('09:00')), s(ava, pre('09:00'))], fam)).toBe(1);
    expect(adultsNeeded([s(ava, tot('09:00')), s(ben, tot('09:00'))], fam)).toBe(3);
    // Different pools: the parent on deck at pool B keeps Cleo company.
    expect(adultsNeeded([s(ava, tot('09:00')), s(ben, pre('09:00', { poolId: 'b', sessionId: 'b-w' }))], fam)).toBe(2);
    // A kid who doesn't need supervision can wait on their own.
    const olderBen = kid(1, { needsSupervision: false });
    expect(adultsNeeded([s(ava, tot('09:00'))], [ava, olderBen])).toBe(1);
  });

  it('fades a parent-in-water class on its own when a sibling would be unwatched', () => {
    const [ava, ben] = [kid(0), kid(1)];
    ava.groups = [tot('09:00')];
    ben.groups = [pre('14:00')];
    let items = buildCalendarItems([ava, ben], {}, one, true);
    expect(at(items, ava).available).toBe(false);
    expect(at(items, ava).unwatched).toEqual([ben]);
    // Ben's regular lesson is fine: the parent on deck watches Ava.
    expect(at(items, ben).available).toBe(true);
    // Unpainted time counts as two parents.
    items = buildCalendarItems([ava, ben], {}, open, true);
    expect(at(items, ava).available).toBe(true);
  });

  it('only outlines back-to-back classes when the waiting kid is covered', () => {
    const [ava, ben] = [kid(0), kid(1)];
    ava.groups = [tot('09:00')];
    ben.groups = [pre('09:30')];
    expect(buildCalendarItems([ava, ben], {}, one, true).map((i) => i.outline)).toEqual([null, null]);
    expect(buildCalendarItems([ava, ben], {}, open, true).map((i) => i.outline)).toEqual(['combo', 'combo']);
    // Two regular lessons back-to-back need just one parent.
    ava.groups = [pre('09:00')];
    expect(buildCalendarItems([ava, ben], {}, one, true).map((i) => i.outline)).toEqual(['combo', 'combo']);
  });

  it('lets a same-time match rescue a class that is short on its own', () => {
    const [ava, ben] = [kid(0), kid(1)];
    ava.groups = [tot('09:00')];
    ben.groups = [pre('09:00')];
    const items = buildCalendarItems([ava, ben], {}, one, true);
    expect(items.map((i) => i.outline)).toEqual(['combo', 'combo']);
    expect(items.map((i) => i.available)).toEqual([true, true]);
    // Once Ben has a different class picked, Ava's is short again.
    ben.groups = [pre('09:00'), pre('15:00')];
    const picked = buildCalendarItems([ava, ben], { [ben.child.id]: ben.groups[1].key }, one, true);
    expect(at(picked, ava).available).toBe(false);
  });

  it('needs a watcher while one of two overlapping classes runs alone', () => {
    const [ava, ben] = [kid(0), kid(1)];
    ava.groups = [tot('09:00', { durationMin: 45 })];
    ben.groups = [pre('09:00')];
    expect(buildCalendarItems([ava, ben], {}, one, true).map((i) => i.outline)).toEqual([null, null]);
    expect(buildCalendarItems([ava, ben], {}, open, true).map((i) => i.outline)).toEqual(['combo', 'combo']);
  });

  it('never outlines what no painting can cover', () => {
    const [ava, ben, cleo] = [kid(0), kid(1), kid(2)];
    ava.groups = [tot('09:00')];
    ben.groups = [tot('09:00')];
    cleo.groups = [pre('14:00')];
    const items = buildCalendarItems([ava, ben, cleo], {}, open, true);
    expect(at(items, ava).outline).toBeNull();
  });
});

describe('matching classes at other pools', () => {
  const kid = (i: number, p: Parameters<typeof child>[0] = {}) => deriveKid(child({ needsSupervision: false, ...p }), i, [], idx);
  const atB = { poolId: 'b', sessionId: 'b-w' };

  it('only outlines same-time classes, and only when turned on', () => {
    const [ava, ben] = [kid(0), kid(1)];
    ava.groups = [group({ start: '09:00', days: [5] })];
    ben.groups = [group({ start: '09:15', days: [5], ...atB })];
    expect(buildCalendarItems([ava, ben], {}, open, true).map((i) => i.outline)).toEqual([null, null]);
    expect(buildCalendarItems([ava, ben], {}, open, true, true).map((i) => i.outline)).toEqual(['split', 'split']);
    // Back-to-back across pools isn't a match.
    ben.groups = [group({ start: '09:30', days: [5], ...atB })];
    expect(buildCalendarItems([ava, ben], {}, open, true, true).map((i) => i.outline)).toEqual([null, null]);
  });

  it('needs a parent at each pool', () => {
    const a = { kidId: 'a', group: group({ start: '09:00', days: [5] }) };
    const b = { kidId: 'b', group: group({ start: '09:00', days: [5], ...atB }) };
    expect(pairOutlineOnDay(a, b, 5, one, true, [], true)).toBeNull();
    expect(pairOutlineOnDay(a, b, 5, open, true, [], true)).toBe('split');
  });

  it('ranks a great combo above a split', () => {
    const [ava, ben, cleo] = [kid(0), kid(1), kid(2)];
    ava.groups = [group({ start: '09:00', days: [5] })];
    ben.groups = [group({ start: '09:30', days: [5] })];
    cleo.groups = [group({ start: '09:00', days: [5], ...atB })];
    const items = buildCalendarItems([ava, ben, cleo], {}, open, true, true);
    expect(items.map((i) => i.outline)).toEqual(['combo', 'combo', 'split']);
  });
});

describe('class occupancy', () => {
  const at = (spotsLeft?: number) => prog({ name: 'Crab', start: '10:00', days: [5], spotsLeft });

  it('marks a class full only when every identical section is', () => {
    const [both] = groupSections([at(0), at(0)], idx);
    expect(both).toMatchObject({ full: true, spotsLeft: 0 });
    const [one] = groupSections([at(0), at(2)], idx);
    expect(one).toMatchObject({ full: false, spotsLeft: 2 });
  });

  it('says a full class has a waitlist when any section does', () => {
    const full = (waitlist?: boolean) => prog({ name: 'Orca', start: '11:00', days: [5], spotsLeft: 0, waitlist });
    expect(groupSections([full(false), full(true)], idx)[0].waitlist).toBe(true);
    expect(groupSections([full(false), full(false)], idx)[0].waitlist).toBe(false);
    expect(groupSections([full(false), full(undefined)], idx)[0].waitlist).toBeUndefined();
  });

  it("doesn't guess when the booking site doesn't say", () => {
    const [unknown] = groupSections([at(0), at(undefined)], idx);
    expect(unknown.full).toBe(false);
    expect(unknown.spotsLeft).toBeUndefined();
  });
});
