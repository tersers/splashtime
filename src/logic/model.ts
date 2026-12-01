import type {
  AvailabilityBlock,
  Catalog,
  Child,
  DateString,
  Pool,
  Program,
  ProgramCategory,
  Session,
  TermConfig,
  Weekday,
} from '../types';
import { minParents } from './availability';
import { formatDate, parseTime } from './time';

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
}

export interface KidInfo {
  child: Child;
  index: number;
  displayName: string;
  hasAge: boolean;
  /** Categories the child is eligible for, younger first. More than one means a choice exists. */
  categoryOptions: ProgramCategory[];
  /** Skill levels in the chosen categories. More than one means a level filter is offered. */
  levelOptions: string[];
  groups: ClassGroup[];
}

export type Outline = 'combo' | 'near' | null;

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
  /** False when it clashes with another kid's selected class. */
  compatible: boolean;
  selected: boolean;
}

export type Term = TermConfig;

/** Whether a pool can be picked in a term, and why not. */
export interface PoolAvailability {
  posted: boolean;
  /** Shown on a pool that can't be picked: "Closed for good…", "Schedule expected Sat, Dec 5". */
  note?: string;
}

// ---------------------------------------------------------------------------
// Basics

export function childDisplayName(child: Child, index: number): string {
  return child.name.trim() || `Swimmer ${index + 1}`;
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
  if (session && catalog.programs.some((p) => p.sessionId === session.id)) return { posted: true };
  const expected = term.pools?.[poolId]?.expectedPosting;
  return { posted: false, note: expected ? `${term.name} schedule expected ${formatDate(expected, false)}` : `${term.name} schedule not posted yet` };
}

/** The first term that hasn't ended yet, else the latest. */
export function defaultTermId(terms: Term[], today: DateString): string | null {
  return (terms.find((t) => t.endDate >= today) ?? terms[terms.length - 1])?.id ?? null;
}

function compareLevels(order: readonly string[]) {
  return (a: string, b: string) => {
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0 || ib >= 0) return ia >= 0 ? -1 : 1;
    return a.localeCompare(b, undefined, { numeric: true });
  };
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
    });
  }
  return [...map.values()];
}

// ---------------------------------------------------------------------------
// Eligibility per child

export function deriveKid(child: Child, index: number, candidates: Program[], idx: CatalogIndex): KidInfo {
  const displayName = childDisplayName(child, index);
  const hasAge = child.birthYear !== null && child.birthMonth !== null;
  const eligible = candidates.filter((p) => {
    // Age is measured on each pool's session start date, not today.
    const age = ageInMonths(child, idx.session(p).startDate);
    return age !== null && age >= p.ageMinMonths && age < p.ageMaxMonths;
  });

  const categoryOptions = [...new Map(eligible.map((p) => [p.categoryId, idx.category(p)])).values()].sort(
    (a, b) => a.order - b.order,
  );
  let chosen = categoryOptions;
  if (categoryOptions.length > 1 && child.preference === 'younger') chosen = [categoryOptions[0]];
  if (categoryOptions.length > 1 && child.preference === 'older') chosen = [categoryOptions[categoryOptions.length - 1]];
  const chosenIds = new Set(chosen.map((c) => c.id));
  const inCategory = eligible.filter((p) => chosenIds.has(p.categoryId));

  const levelOptions = [...new Set(inCategory.flatMap((p) => p.levels ?? []))].sort(compareLevels(idx.catalog.levelOrder));
  const levelActive = levelOptions.length > 1 && child.level !== null && levelOptions.includes(child.level);
  const shown = levelActive ? inCategory.filter((p) => p.levels?.includes(child.level!)) : inCategory;

  return { child, index, displayName, hasAge, categoryOptions, levelOptions, groups: groupSections(shown, idx) };
}

/**
 * Parent count is only asked with 2+ kids AND (a parent-in-water class is in
 * play OR more than one pool is selected).
 */
export function parentCountNeeded(kids: KidInfo[], selectedPoolCount: number): boolean {
  if (kids.length < 2) return false;
  return selectedPoolCount > 1 || kids.some((k) => k.groups.some((g) => g.parentInWater));
}

// ---------------------------------------------------------------------------
// Calendar items, outlines and compatibility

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

/**
 * Outline between two classes for different kids. Only classes at the same
 * pool in the same session count; travel between pools is never assumed.
 */
export function pairOutlineOnDay(
  a: ClassGroup,
  b: ClassGroup,
  day: Weekday,
  blocks: AvailabilityBlock[],
  countParents: boolean,
): Outline {
  if (a.pool.id !== b.pool.id || a.session.id !== b.session.id) return null;
  if (!a.days.includes(day) || !b.days.includes(day)) return null;
  if (overlaps(a, b)) {
    const required = Math.max(1, Number(a.parentInWater) + Number(b.parentInWater));
    const have = minParents(blocks, day, Math.min(a.start, b.start), Math.max(a.end, b.end), countParents);
    return have >= required ? 'combo' : null;
  }
  const gap = a.start >= b.end ? a.start - b.end : b.start - a.end;
  if (gap <= 30) return 'combo';
  if (gap <= 60) return 'near';
  return null;
}

/** The best outline across all the days two classes share. */
export function pairOutline(
  a: ClassGroup,
  b: ClassGroup,
  blocks: AvailabilityBlock[],
  countParents: boolean,
): Outline {
  let best: Outline = null;
  for (const d of sharedDays(a, b)) {
    const o = pairOutlineOnDay(a, b, d, blocks, countParents);
    if (o === 'combo') return o;
    if (o) best = o;
  }
  return best;
}

/**
 * Whether `g` can be taken alongside other kids' selected classes. Overlapping
 * classes need enough parents: at least one per pool, plus one per extra kid
 * in a parent-in-water class at that pool.
 */
export function isCompatible(
  g: ClassGroup,
  selected: ClassGroup[],
  blocks: AvailabilityBlock[],
  countParents: boolean,
): boolean {
  for (const d of g.days) {
    const concurrent = selected.filter((s) => s.days.includes(d) && overlaps(s, g) && datesOverlap(s, g));
    if (concurrent.length === 0) continue;
    const points = new Set<number>([g.start]);
    for (const s of concurrent) {
      if (s.start > g.start && s.start < g.end) points.add(s.start);
      if (s.end > g.start && s.end < g.end) points.add(s.end);
    }
    const sorted = [...points].sort((x, y) => x - y);
    for (let i = 0; i < sorted.length; i++) {
      const from = sorted[i];
      const to = sorted[i + 1] ?? g.end;
      const active = [g, ...concurrent.filter((s) => s.start <= from && from < s.end)];
      const byPool = new Map<string, number>();
      for (const c of active) byPool.set(c.pool.id, (byPool.get(c.pool.id) ?? 0) + Number(c.parentInWater));
      let required = 0;
      for (const piw of byPool.values()) required += Math.max(1, piw);
      if (minParents(blocks, d, from, to, countParents) < required) return false;
    }
  }
  return true;
}

export function buildCalendarItems(
  kids: KidInfo[],
  selections: Record<string, string>,
  blocks: AvailabilityBlock[],
  countParents: boolean,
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
        compatible: true,
        selected: selections[kid.child.id] === group.key,
      });
    }
  }

  const hasSelection = new Set(items.filter((i) => i.selected).map((i) => i.kid.child.id));
  // Combos need both classes inside the parents' availability. Once a kid has a
  // selection, only that class can pair up for them.
  const isPartner = (i: CalItem) => i.available && (!hasSelection.has(i.kid.child.id) || i.selected);

  const rank = { combo: 2, near: 1 } as const;
  const better = (o: Outline, than: Outline | undefined) => o !== null && (!than || rank[o] > rank[than]);
  const bump = (i: CalItem, d: Weekday, o: Outline) => {
    if (better(o, i.outline)) i.outline = o;
    if (better(o, i.dayOutline[d])) i.dayOutline[d] = o;
  };

  const buckets = new Map<string, CalItem[]>();
  for (const i of items) {
    const k = `${i.group.pool.id}|${i.group.session.id}`;
    (buckets.get(k) ?? buckets.set(k, []).get(k)!).push(i);
  }
  for (const bucket of buckets.values()) {
    for (let x = 0; x < bucket.length; x++) {
      for (let y = x + 1; y < bucket.length; y++) {
        const a = bucket[x];
        const b = bucket[y];
        if (a.kid.child.id === b.kid.child.id || !isPartner(a) || !isPartner(b)) continue;
        for (const d of sharedDays(a.group, b.group)) {
          const o = pairOutlineOnDay(a.group, b.group, d, blocks, countParents);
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

  const selectedItems = items.filter((i) => i.selected);
  for (const i of items) {
    const others = selectedItems.filter((s) => s.kid.child.id !== i.kid.child.id).map((s) => s.group);
    i.compatible = others.length === 0 || isCompatible(i.group, others, blocks, countParents);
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
