/** Turns raw classes from the booking sites into the app's sessions and programs. Pure, so it's testable. */
import type { Pool, Program, Session, TermConfig } from '../../src/types.ts';
import { classify, cleanName, type LevelScheme } from '../../src/data/levels.ts';
import { addDays } from '../../src/logic/time.ts';
import type { PoolSource, RawClass } from './types.ts';

export interface Schedule {
  sessions: Session[];
  programs: Program[];
}

export interface BuildResult extends Schedule {
  /** Class names no rule in src/data/levels.ts matches or ignores, per pool. */
  unmapped: { poolId: string; name: string }[];
}

/**
 * "SCP - Swim for Life: Octopus" → "Octopus", "4 - Octopus" → "Octopus", "OAK BAY SWIM 1" → "Oak Bay Swim 1",
 * "WHY Swim Lesson - Saturday 10:00am - Dolphin (6-12yrs)" → "Dolphin".
 */
export function displayName(raw: string): string {
  let n = cleanName(raw)
    .replace(/^(SCP|GH) - /i, '')
    .replace(/^WHY /, '')
    .replace(/ - (mon|tues|wednes|thurs|fri|satur|sun)day \d{1,2}:\d{2} ?[ap]m\b/i, '')
    .replace(/^Swim Lesson - /i, '')
    .replace(/ \(\d+ ?- ?\d+ ?yrs\)$/i, '')
    .replace(/^Swim for Life: /i, '')
    .replace(/^LSS /i, '')
    .replace(/^\d+ - /, '');
  if (n === n.toUpperCase()) n = n.toLowerCase().replace(/\b\p{L}/gu, (c) => c.toUpperCase());
  return n;
}

/** The term a class belongs to: its first class falls between a week before the term starts and the term's end. */
export function termFor(c: Pick<RawClass, 'startDate'>, terms: TermConfig[]): TermConfig | undefined {
  return terms.find((t) => c.startDate >= addDays(t.startDate, -7) && c.startDate <= t.endDate);
}

/** The most common value; ties go to the earliest. */
function mostCommon(values: string[]): string | undefined {
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
}

export function buildSchedule(raw: RawClass[], terms: TermConfig[], pools: Pool[], sources: Record<string, PoolSource>): BuildResult {
  const unmapped = new Map<string, { poolId: string; name: string }>();
  const byPoolTerm = new Map<string, { term: TermConfig; poolId: string; programs: (Program & { opens?: string })[] }>();
  const seen = new Set<string>();

  for (const c of raw) {
    const term = termFor(c, terms);
    if (!term) continue;
    const scheme: LevelScheme = sources[c.poolId].source.scheme;
    const kind = classify(scheme, c.name);
    if (kind === 'ignore') continue;
    if (kind === null) {
      unmapped.set(`${c.poolId}|${cleanName(c.name)}`, { poolId: c.poolId, name: cleanName(c.name) });
      continue;
    }
    const id = `${c.poolId}-${c.courseCode}`;
    if (seen.has(id)) continue;
    seen.add(id);

    const key = `${c.poolId}|${term.id}`;
    const group = byPoolTerm.get(key) ?? { term, poolId: c.poolId, programs: [] };
    byPoolTerm.set(key, group);
    group.programs.push({
      id,
      name: displayName(c.name),
      poolId: c.poolId,
      sessionId: `${c.poolId}-${term.id}`,
      categoryId: kind.categoryId,
      levels: kind.levels,
      ageMinMonths: c.ageMinMonths,
      ageMaxMonths: c.ageMaxMonths,
      days: c.days,
      start: c.start,
      durationMin: c.durationMin,
      ...(kind.parentInWater !== undefined && { parentInWater: kind.parentInWater }),
      ...(c.registrationUrl && { registrationUrl: c.registrationUrl }),
      courseCode: c.courseCode,
      ...(c.price !== undefined && { price: c.price }),
      startDate: c.startDate,
      endDate: c.endDate,
      ...(c.classCount !== undefined && { classCount: c.classCount }),
      ...(c.spotsLeft !== undefined && { spotsLeft: c.spotsLeft }),
      ...(c.spotsLeft === 0 && c.waitlist !== undefined && { waitlist: c.waitlist }),
      opens: c.registrationOpens,
    });
  }

  const sessions: Session[] = [];
  const programs: Program[] = [];
  for (const { term, poolId, programs: list } of byPoolTerm.values()) {
    const opens = term.pools?.[poolId]?.registrationOpens ?? mostCommon(list.map((p) => p.opens).filter((o): o is string => !!o));
    sessions.push({
      id: `${poolId}-${term.id}`,
      poolId,
      termId: term.id,
      termName: term.name,
      name: `${term.name} Swim Lessons`,
      startDate: list.map((p) => p.startDate!).sort()[0],
      endDate: list.map((p) => p.endDate!).sort().at(-1)!,
      ...(opens && { registrationOpens: opens }),
      registrationUrl: sources[poolId].registrationUrl,
    });
    for (const { opens: _, ...p } of list) programs.push(p);
  }

  const poolOrder = new Map(pools.map((p, i) => [p.id, i]));
  const termOrder = new Map(terms.map((t, i) => [t.id, i]));
  sessions.sort((a, b) => termOrder.get(a.termId)! - termOrder.get(b.termId)! || poolOrder.get(a.poolId)! - poolOrder.get(b.poolId)!);
  // Stable order keeps the committed file's diffs readable.
  programs.sort((a, b) => a.sessionId.localeCompare(b.sessionId) || a.id.localeCompare(b.id, undefined, { numeric: true }));
  return { sessions, programs, unmapped: [...unmapped.values()] };
}
