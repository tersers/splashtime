import type {
  AvailabilityBlock,
  Catalog,
  Child,
  DateString,
  Pool,
  Program,
  ProgramCategory,
  Session,
  StagedPosting,
  TermConfig,
  Weekday,
} from '../types';
import { SUPERVISE_UNDER_YEARS } from '../data/supervision';
import { minParents } from './availability';
import { formatClock, formatDate, parseTime } from './time';

export interface ClassGroup {
  /** Identifies identical parallel sections: same pool, session, class, days and time. */
  key: string;
  program: Program;
  sections: Program[];
  pool: Pool;
  session: Session;
  category: ProgramCategory;
  /** First and last class (the program's own dates, else the session's). */
  startDate: DateString;
  endDate: DateString;
  days: Weekday[];
  start: number;
  end: number;
  parentInWater: boolean;
  /** Every section had no spaces left at the last refresh. */
  full: boolean;
  /** Spaces left across the sections, when the booking site says for each. */
  spotsLeft?: number;
  /** For a full class: some section's waitlist is open (true), none are (false), or unknown. */
  waitlist?: boolean;
}

export interface KidInfo {
  child: Child;
  index: number;
  displayName: string;
  hasAge: boolean;
  /** A level is picked and some candidate class teaches it. */
  hasLevel: boolean;
  /**
   * Levels with classes for the kid's age at the candidate pools, so the picker
   * can mark the rest. Null without an age.
   */
  levelsForAge: Set<string> | null;
  /**
   * The age fits more than one level of the same naming scheme (say Preschool 1
   * to 5) and no level is picked. Past the youngest classes, levels follow skill
   * rather than age, so no classes show until the parent picks one.
   */
  needsLevel: boolean;
  /** Needs an adult watching them while out of the water (see needsSupervision). */
  supervised: boolean;
  /** Categories the child is eligible for, younger first. More than one means a choice exists. */
  categoryOptions: ProgramCategory[];
  groups: ClassGroup[];
}

/** One level in the picker, with the pools that teach it. */
export interface LevelOption {
  level: string;
  /** What pools print instead, e.g. "Octopus" for "Preschool 1". */
  alias?: string;
  /** Short names, in catalog order. */
  poolNames: string[];
  /** The ages its classes take at those pools, in months (max exclusive), widest across pools. */
  ageMinMonths: number;
  ageMaxMonths: number;
}

/** One naming scheme's levels in the picker, e.g. Swim for Life. */
export interface LevelSection {
  id: string;
  name: string;
  /** Short names of the candidate pools using this scheme. */
  poolNames: string[];
  options: LevelOption[];
}

/**
 * `combo`: same pool, together or ≤30 min apart. `split`: at the same time at
 * different pools, a parent at each (only when asked for). `near`: same pool,
 * 31–60 min apart.
 */
export type Outline = 'combo' | 'split' | 'near' | null;

/** One kid in one class. */
export interface Swim {
  kidId: string;
  group: ClassGroup;
}

export interface CalItem {
  key: string;
  kid: KidInfo;
  group: ClassGroup;
  /** Inside the parents' painted availability. */
  available: boolean;
  /** Best outline on any of the class's days (drives filters and the legend). */
  outline: Outline;
  /** Outline per day of the week. */
  dayOutline: Partial<Record<Weekday, Outline>>;
  /** Keys of the items this one forms a great combo with, per day. */
  comboPartners: Partial<Record<Weekday, string[]>>;
  /**
   * Kids who'd be left without an adult while a parent is in the water for
   * this class, when that's why it's unavailable. Empty otherwise.
   */
  unwatched: KidInfo[];
  /** False when it clashes with another kid's selected class. */
  compatible: boolean;
  selected: boolean;
}

export type Term = TermConfig;

/** Whether a pool can be picked in a term, and why not. */
export interface PoolAvailability {
  posted: boolean;
  /**
   * Shown on a pool that can't be picked ("Closed for good…", "Schedule expected
   * Sat, Dec 5"), or on a posted pool whose remaining programs are still due.
   */
  note?: string;
}

// ---------------------------------------------------------------------------
// Basics

export function childDisplayName(child: Child, index: number): string {
  return child.name.trim() || `Swimmer ${index + 1}`;
}

/**
 * Whether a kid needs an adult watching them out of the water: the parent's
 * choice if they made one, else whether they're under SUPERVISE_UNDER_YEARS
 * on `today`. Kids without an age (or without `today`) default to no.
 */
export function needsSupervision(child: Child, today?: DateString): boolean {
  if (child.needsSupervision != null) return child.needsSupervision;
  const age = today ? ageInMonths(child, today) : null;
  return age !== null && age < SUPERVISE_UNDER_YEARS * 12;
}

/** Whole months old on `date` (birthdays are treated as the 1st of the month). */
export function ageInMonths(child: Child, date: DateString): number | null {
  if (child.birthYear === null || child.birthMonth === null) return null;
  const [y, m] = date.split('-').map(Number);
  return (y - child.birthYear) * 12 + (m - child.birthMonth);
}

/** Birth year/month for someone who is `years`y `months`m old on `today`. */
export function birthFromAge(years: number, months: number, today: DateString): { year: number; month: number } {
  const [y, m] = today.split('-').map(Number);
  const total = y * 12 + (m - 1) - (years * 12 + months);
  return { year: Math.floor(total / 12), month: (total % 12) + 1 };
}

/** The terms in the picker, from src/data/terms.ts. */
export function listTerms(catalog: Catalog): Term[] {
  return catalog.terms;
}

/**
 * A pool is posted for a term once its booking site lists classes for it. Until
 * then it's greyed out, with the date it's due if terms.ts knows it.
 */
export function poolAvailability(catalog: Catalog, term: Term | undefined, poolId: string): PoolAvailability {
  const pool = catalog.pools.find((p) => p.id === poolId);
  if (pool?.closed) return { posted: false, note: pool.closed };
  if (!term) return { posted: false, note: 'No schedule' };
  const session = catalog.sessions.find((s) => s.poolId === poolId && s.termId === term.id);
  const posted = new Set(session ? catalog.programs.filter((p) => p.sessionId === session.id).map((p) => p.categoryId) : []);
  const expected = term.pools?.[poolId]?.expectedPosting;
  if (!expected || typeof expected === 'string') {
    if (posted.size) return { posted: true };
    return { posted: false, note: expected ? `${term.name} schedule expected ${formatPostingTime(expected)}` : `${term.name} schedule not posted yet` };
  }
  // Staged: a step is still due while none of its categories has classes.
  const named = new Set(expected.flatMap((step) => step.categories ?? []));
  const covers = (step: StagedPosting, cat: string) => (step.categories ? step.categories.includes(cat) : !named.has(cat));
  const due = expected.filter((step) => ![...posted].some((cat) => covers(step, cat)));
  const when = due.map((step) => `${formatPostingTime(step.at)} (${step.label ?? 'other programs'})`).join(', ');
  if (!posted.size) return { posted: false, note: `${term.name} schedule expected ${when}` };
  return due.length ? { posted: true, note: `More classes expected ${when}` } : { posted: true };
}

/** "Mon, Dec 7" or "Mon, Dec 7 at 12pm". */
function formatPostingTime(at: string): string {
  const [date, time] = at.split('T');
  return time ? `${formatDate(date, false)} at ${formatClock(parseTime(time))}` : formatDate(date, false);
}

/** The first term that hasn't ended yet, else the latest. */
export function defaultTermId(terms: Term[], today: DateString): string | null {
  return (terms.find((t) => t.endDate >= today) ?? terms[terms.length - 1])?.id ?? null;
}

// ---------------------------------------------------------------------------
// Catalog lookups and grouping

export class CatalogIndex {
  readonly pools: Map<string, Pool>;
  readonly sessions: Map<string, Session>;
  readonly categories: Map<string, ProgramCategory>;

  constructor(readonly catalog: Catalog) {
    this.pools = new Map(catalog.pools.map((p) => [p.id, p]));
    this.sessions = new Map(catalog.sessions.map((s) => [s.id, s]));
    this.categories = new Map(catalog.categories.map((c) => [c.id, c]));
  }

  session(p: Program): Session {
    return this.sessions.get(p.sessionId)!;
  }

  category(p: Program): ProgramCategory {
    return this.categories.get(p.categoryId)!;
  }

  parentInWater(p: Program): boolean {
    return p.parentInWater ?? this.category(p).parentInWater;
  }

  programsFor(termId: string | null, poolIds: ReadonlySet<string>): Program[] {
    return this.catalog.programs.filter((p) => poolIds.has(p.poolId) && this.session(p).termId === termId);
  }
}

/** What a full class's tooltip and summary say. Occupancy comes from the daily refresh, so it can be a day out of date. */
export function fullNote(waitlist: boolean | undefined): string {
  if (waitlist === true) return 'Full at the last daily check. Waitlist open.';
  if (waitlist === false) return 'Full at the last daily check. No waitlist.';
  return 'Full at the last daily check. The booking site may have a waitlist.';
}

export function groupKey(p: Program): string {
  return [p.poolId, p.sessionId, p.name, [...p.days].sort().join(''), p.start, p.durationMin, p.startDate ?? '', p.endDate ?? ''].join('|');
}

export function groupSections(programs: Program[], idx: CatalogIndex): ClassGroup[] {
  const map = new Map<string, ClassGroup>();
  for (const p of programs) {
    const key = groupKey(p);
    const existing = map.get(key);
    if (existing) {
      existing.sections.push(p);
      continue;
    }
    const start = parseTime(p.start);
    const session = idx.session(p);
    map.set(key, {
      key,
      program: p,
      sections: [p],
      pool: idx.pools.get(p.poolId)!,
      session,
      category: idx.category(p),
      startDate: p.startDate ?? session.startDate,
      endDate: p.endDate ?? session.endDate,
      days: [...p.days].sort() as Weekday[],
      start,
      end: start + p.durationMin,
      parentInWater: idx.parentInWater(p),
      full: false,
    });
  }
  const groups = [...map.values()];
  for (const g of groups) {
    const spots = g.sections.map((s) => s.spotsLeft);
    if (spots.every((n): n is number => n !== undefined)) {
      g.spotsLeft = spots.reduce((a, b) => a + b, 0);
      g.full = g.spotsLeft === 0;
    }
    if (g.full) {
      const lists = g.sections.map((s) => s.waitlist);
      if (lists.some((w) => w === true)) g.waitlist = true;
      else if (lists.every((w) => w === false)) g.waitlist = false;
    }
  }
  return groups;
}

// ---------------------------------------------------------------------------
// Eligibility per child

export function deriveKid(
  child: Child,
  index: number,
  candidates: Program[],
  idx: CatalogIndex,
  /** For the supervision default; without it only an explicit choice counts. */
  today?: DateString,
): KidInfo {
  const displayName = childDisplayName(child, index);
  const hasAge = child.birthYear !== null && child.birthMonth !== null;
  const level = child.level;
  // A level none of these pools teach (say its pool was unticked) is ignored.
  const hasLevel = level !== null && candidates.some((p) => p.levels?.includes(level));
  const fitsAge = (p: Program) => {
    // Age is measured on each pool's session start date, not today.
    const age = ageInMonths(child, idx.session(p).startDate);
    return age !== null && age >= p.ageMinMonths && age < p.ageMaxMonths;
  };
  const forAge = hasAge ? candidates.filter(fitsAge) : [];
  const levelsForAge = new Set(forAge.flatMap((p) => p.levels ?? []));
  // Age alone only settles it when each scheme has at most one level for that age.
  const needsLevel =
    hasAge && !hasLevel && idx.catalog.levelSchemes.some((s) => s.levels.filter((l) => levelsForAge.has(l)).length > 1);
  // An age, a level, or both: with both, a class must fit each.
  const eligible = hasLevel
    ? (hasAge ? forAge : candidates).filter((p) => p.levels!.includes(level!))
    : needsLevel
      ? []
      : forAge;

  const categoryOptions = [...new Map(eligible.map((p) => [p.categoryId, idx.category(p)])).values()].sort(
    (a, b) => a.order - b.order,
  );
  let chosen = categoryOptions;
  if (categoryOptions.length > 1 && child.preference === 'younger') chosen = [categoryOptions[0]];
  if (categoryOptions.length > 1 && child.preference === 'older') chosen = [categoryOptions[categoryOptions.length - 1]];
  const chosenIds = new Set(chosen.map((c) => c.id));
  const shown = eligible.filter((p) => chosenIds.has(p.categoryId));

  return {
    child,
    index,
    displayName,
    hasAge,
    hasLevel,
    levelsForAge: hasAge ? levelsForAge : null,
    needsLevel,
    supervised: needsSupervision(child, today),
    categoryOptions,
    groups: groupSections(shown, idx),
  };
}

/**
 * The level picker's sections: each scheme's levels that the candidate
 * classes teach, in teaching order. Ages are left out so a parent can pick a
 * level before (or instead of) giving one.
 */
export function levelSections(candidates: Program[], idx: CatalogIndex): LevelSection[] {
  const poolsByLevel = new Map<string, Set<string>>();
  const agesByLevel = new Map<string, { min: number; max: number }>();
  for (const p of candidates) {
    for (const l of p.levels ?? []) {
      const set = poolsByLevel.get(l) ?? new Set<string>();
      set.add(p.poolId);
      poolsByLevel.set(l, set);
      const ages = agesByLevel.get(l);
      agesByLevel.set(
        l,
        ages
          ? { min: Math.min(ages.min, p.ageMinMonths), max: Math.max(ages.max, p.ageMaxMonths) }
          : { min: p.ageMinMonths, max: p.ageMaxMonths },
      );
    }
  }
  const names = (ids: Set<string>) => idx.catalog.pools.filter((p) => ids.has(p.id)).map((p) => p.shortName);
  return idx.catalog.levelSchemes
    .map((s) => {
      const levels = s.levels.filter((l) => poolsByLevel.has(l));
      const all = new Set(levels.flatMap((l) => [...poolsByLevel.get(l)!]));
      return {
        id: s.id,
        name: s.name,
        poolNames: names(all),
        options: levels.map((l) => {
          const alias = idx.catalog.levelAliases[l];
          const ages = agesByLevel.get(l)!;
          return {
            level: l,
            ...(alias && { alias }),
            poolNames: names(poolsByLevel.get(l)!),
            ageMinMonths: ages.min,
            ageMaxMonths: ages.max,
          };
        }),
      };
    })
    .filter((s) => s.options.length > 0);
}

/**
 * A class's ages the way rec guides print them: months for babies ("4–12 mo"),
 * else whole years of age ("3–5 yrs" for 36 to under 72 months). Booking sites
 * disagree by a month on where a range ends (72 vs 73), so ends are rounded.
 */
export function formatAgeRange(minMonths: number, maxMonths: number): string {
  // An exclusive end one month past a whole year ("up to 12 months" stored as 13) means that year.
  const max = maxMonths % 12 === 1 ? maxMonths - 1 : maxMonths;
  if (max <= 24) return `${minMonths}–${max} mo`;
  const hi = Math.round(max / 12) - 1;
  const lo = Math.floor(minMonths / 12);
  if (minMonths < 12) return `${minMonths} mo–${hi} yrs`;
  return lo >= hi ? `${lo} yrs` : `${lo}–${hi} yrs`;
}

/**
 * Parent count is only asked with 2+ kids AND (a parent-in-water class is in
 * play OR more than one pool is selected).
 */
export function parentCountNeeded(kids: KidInfo[], selectedPoolCount: number): boolean {
  if (kids.length < 2) return false;
  return selectedPoolCount > 1 || kids.some((k) => k.groups.some((g) => g.parentInWater));
}

function sharedDays(a: ClassGroup, b: ClassGroup): Weekday[] {
  return a.days.filter((d) => b.days.includes(d));
}

function datesOverlap(a: { startDate: DateString; endDate: DateString }, b: { startDate: DateString; endDate: DateString }): boolean {
  return a.startDate <= b.endDate && b.startDate <= a.endDate;
}

function overlaps(a: { start: number; end: number }, b: { start: number; end: number }): boolean {
  return a.start < b.end && b.start < a.end;
}

export function isAvailable(g: ClassGroup, blocks: AvailabilityBlock[], countParents: boolean): boolean {
  return g.days.every((d) => minParents(blocks, d, g.start, g.end, countParents) >= 1);
}

// ---------------------------------------------------------------------------
// How many adults a moment needs

/** Kids who need supervision and aren't in any of the `active` classes. */
export function waitingKids(active: Swim[], family: KidInfo[]): KidInfo[] {
  const swimming = new Set(active.map((s) => s.kidId));
  return family.filter((k) => k.supervised && !swimming.has(k.child.id));
}

/**
 * Adults needed while the `active` classes run at once: at each pool, one per
 * kid in a parent-in-water class there (at least one). Kids who need
 * supervision and aren't in a class need one more adult, unless a parent is
 * already out of the water at one of the pools to keep them company.
 */
export function adultsNeeded(active: Swim[], family: KidInfo[]): number {
  const byPool = new Map<string, number>();
  for (const s of active) byPool.set(s.group.pool.id, (byPool.get(s.group.pool.id) ?? 0) + Number(s.group.parentInWater));
  let n = 0;
  let onDeck = false;
  for (const inWater of byPool.values()) {
    n += Math.max(1, inWater);
    if (inWater === 0) onDeck = true;
  }
  if (!onDeck && waitingKids(active, family).length > 0) n++;
  return n;
}

/** Whether there are enough parents at every moment one of `swims` runs on `day`. */
export function enoughAdults(
  swims: Swim[],
  day: Weekday,
  blocks: AvailabilityBlock[],
  countParents: boolean,
  family: KidInfo[],
): boolean {
  const points = [...new Set(swims.flatMap((s) => [s.group.start, s.group.end]))].sort((x, y) => x - y);
  for (let i = 0; i < points.length - 1; i++) {
    const from = points[i];
    const active = swims.filter((s) => s.group.start <= from && from < s.group.end);
    if (active.length === 0) continue; // between classes everyone's together
    if (minParents(blocks, day, from, points[i + 1], countParents) < adultsNeeded(active, family)) return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Calendar items, outlines and compatibility

/**
 * Outline between two classes for different kids on `day`. Same pool and
 * session: together or close by. Different pools: only overlapping classes,
 * and only with `crossPool`; travel between pools is never assumed. Either way
 * there must be enough parents while each class runs.
 */
export function pairOutlineOnDay(
  a: Swim,
  b: Swim,
  day: Weekday,
  blocks: AvailabilityBlock[],
  countParents: boolean,
  family: KidInfo[] = [],
  crossPool = false,
): Outline {
  const ga = a.group;
  const gb = b.group;
  if (!ga.days.includes(day) || !gb.days.includes(day)) return null;
  let outline: Outline = null;
  if (ga.pool.id !== gb.pool.id) {
    if (crossPool && overlaps(ga, gb) && datesOverlap(ga, gb)) outline = 'split';
  } else if (ga.session.id === gb.session.id) {
    const gap = overlaps(ga, gb) ? 0 : ga.start >= gb.end ? ga.start - gb.end : gb.start - ga.end;
    if (gap <= 30) outline = 'combo';
    else if (gap <= 60) outline = 'near';
  }
  if (!outline || !enoughAdults([a, b], day, blocks, countParents, family)) return null;
  return outline;
}

const RANK = { combo: 3, split: 2, near: 1 } as const;
const better = (o: Outline, than: Outline | undefined) => o !== null && (!than || RANK[o] > RANK[than]);

/** The best outline across all the days two classes share. */
export function pairOutline(
  a: Swim,
  b: Swim,
  blocks: AvailabilityBlock[],
  countParents: boolean,
  family: KidInfo[] = [],
  crossPool = false,
): Outline {
  let best: Outline = null;
  for (const d of sharedDays(a.group, b.group)) {
    const o = pairOutlineOnDay(a, b, d, blocks, countParents, family, crossPool);
    if (better(o, best)) best = o;
  }
  return best;
}

/**
 * Whether `g` can be taken alongside other kids' selected classes: while they
 * overlap, there must be enough parents for all of them (see adultsNeeded).
 */
export function isCompatible(
  g: Swim,
  selected: Swim[],
  blocks: AvailabilityBlock[],
  countParents: boolean,
  family: KidInfo[] = [],
): boolean {
  for (const d of g.group.days) {
    const concurrent = selected.filter(
      (s) => s.group.days.includes(d) && overlaps(s.group, g.group) && datesOverlap(s.group, g.group),
    );
    if (concurrent.length > 0 && !enoughAdults([g, ...concurrent], d, blocks, countParents, family)) return false;
  }
  return true;
}

export function buildCalendarItems(
  kids: KidInfo[],
  selections: Record<string, string>,
  blocks: AvailabilityBlock[],
  countParents: boolean,
  crossPool = false,
): CalItem[] {
  const items: CalItem[] = [];
  for (const kid of kids) {
    for (const group of kid.groups) {
      items.push({
        key: `${kid.child.id}::${group.key}`,
        kid,
        group,
        available: isAvailable(group, blocks, countParents),
        outline: null,
        dayOutline: {},
        comboPartners: {},
        unwatched: [],
        compatible: true,
        selected: selections[kid.child.id] === group.key,
      });
    }
  }
  const swim = (i: CalItem): Swim => ({ kidId: i.kid.child.id, group: i.group });

  const hasSelection = new Set(items.filter((i) => i.selected).map((i) => i.kid.child.id));
  // Combos need both classes inside the parents' availability. Once a kid has a
  // selection, only that class can pair up for them.
  const isPartner = (i: CalItem) => i.available && (!hasSelection.has(i.kid.child.id) || i.selected);

  const bump = (i: CalItem, d: Weekday, o: Outline) => {
    if (better(o, i.outline)) i.outline = o;
    if (better(o, i.dayOutline[d])) i.dayOutline[d] = o;
  };

  // Same-pool pairs only, unless cross-pool matches are on.
  const buckets = new Map<string, CalItem[]>();
  for (const i of items) {
    if (!isPartner(i)) continue;
    const k = crossPool ? 'all' : `${i.group.pool.id}|${i.group.session.id}`;
    (buckets.get(k) ?? buckets.set(k, []).get(k)!).push(i);
  }
  for (const bucket of buckets.values()) {
    for (let x = 0; x < bucket.length; x++) {
      for (let y = x + 1; y < bucket.length; y++) {
        const a = bucket[x];
        const b = bucket[y];
        if (a.kid.child.id === b.kid.child.id) continue;
        for (const d of sharedDays(a.group, b.group)) {
          const o = pairOutlineOnDay(swim(a), swim(b), d, blocks, countParents, kids, crossPool);
          if (!o) continue;
          bump(a, d, o);
          bump(b, d, o);
          if (o === 'combo') {
            (a.comboPartners[d] ??= []).push(b.key);
            (b.comboPartners[d] ??= []).push(a.key);
          }
        }
      }
    }
  }

  // A class that leaves a sibling unwatched on its own is still fine on a day
  // it's matched with that sibling's class at the same time.
  for (const i of items) {
    if (!i.available) continue;
    const short = i.group.days.some(
      (d) =>
        i.dayOutline[d] !== 'combo' &&
        i.dayOutline[d] !== 'split' &&
        !enoughAdults([swim(i)], d, blocks, countParents, kids),
    );
    if (!short) continue;
    i.available = false;
    i.unwatched = waitingKids([swim(i)], kids);
  }

  const selectedItems = items.filter((i) => i.selected);
  for (const i of items) {
    const others = selectedItems.filter((s) => s.kid.child.id !== i.kid.child.id).map(swim);
    i.compatible = others.length === 0 || isCompatible(swim(i), others, blocks, countParents, kids);
  }
  return items;
}

/** Splits a day's classes into runs joined by great-combo pairs; lone classes are runs of one. */
export function comboRuns(items: CalItem[], day: Weekday): CalItem[][] {
  const parent = new Map(items.map((i) => [i.key, i.key]));
  const find = (k: string): string => {
    while (parent.get(k) !== k) {
      parent.set(k, parent.get(parent.get(k)!)!);
      k = parent.get(k)!;
    }
    return k;
  };
  for (const i of items) {
    for (const p of i.comboPartners[day] ?? []) if (parent.has(p)) parent.set(find(i.key), find(p));
  }
  const runs = new Map<string, CalItem[]>();
  for (const i of items) {
    const root = find(i.key);
    const run = runs.get(root);
    if (run) run.push(i);
    else runs.set(root, [i]);
  }
  return [...runs.values()];
}
