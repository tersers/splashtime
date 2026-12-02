import type { AvailabilityBlock, Weekday } from '../types';

/**
 * Parents assumed free at any time before anything is painted: the most the
 * painter offers. Plenty of families can make any time work; painting narrows it.
 */
export const UNPAINTED_PARENTS = 2;

/**
 * Availability semantics:
 * - No blocks at all: every time is open with `UNPAINTED_PARENTS` parents.
 * - Otherwise only painted times are open, with the block's parent count
 *   (or 1 when the parent count isn't being asked).
 */
export function parentsAt(blocks: AvailabilityBlock[], day: Weekday, minute: number, countParents: boolean): number {
  if (blocks.length === 0) return UNPAINTED_PARENTS;
  for (const b of blocks) {
    if (b.day === day && b.start <= minute && minute < b.end) return countParents ? b.parents : 1;
  }
  return 0;
}

/** The fewest parents available at any moment within `[start, end)` on `day`. */
export function minParents(
  blocks: AvailabilityBlock[],
  day: Weekday,
  start: number,
  end: number,
  countParents: boolean,
): number {
  if (blocks.length === 0) return UNPAINTED_PARENTS;
  // Parent count only changes at block boundaries, so checking those suffices.
  const points = new Set<number>([start]);
  for (const b of blocks) {
    if (b.day !== day) continue;
    if (b.start > start && b.start < end) points.add(b.start);
    if (b.end > start && b.end < end) points.add(b.end);
  }
  let min = Infinity;
  for (const p of points) min = Math.min(min, parentsAt(blocks, day, p, countParents));
  return min;
}

/** Sets `[start, end)` on `day` to `parents` (0 erases), merging neighbouring blocks. */
export function paintRange(
  blocks: AvailabilityBlock[],
  day: Weekday,
  start: number,
  end: number,
  parents: 0 | 1 | 2,
): AvailabilityBlock[] {
  if (end <= start) return blocks;
  const others = blocks.filter((b) => b.day !== day);
  const pieces: AvailabilityBlock[] = [];
  for (const b of blocks) {
    if (b.day !== day) continue;
    if (b.end <= start || b.start >= end) {
      pieces.push(b);
      continue;
    }
    if (b.start < start) pieces.push({ ...b, end: start });
    if (b.end > end) pieces.push({ ...b, start: end });
  }
  if (parents > 0) pieces.push({ day, start, end, parents: parents as 1 | 2 });
  pieces.sort((a, b) => a.start - b.start);
  const merged: AvailabilityBlock[] = [];
  for (const p of pieces) {
    const last = merged[merged.length - 1];
    if (last && last.end === p.start && last.parents === p.parents) last.end = p.end;
    else merged.push({ ...p });
  }
  return [...others, ...merged].sort((a, b) => a.day - b.day || a.start - b.start);
}

/** True when every minute of `[start, end)` on `day` is painted with `parents` (or with any count). */
export function isRangePainted(
  blocks: AvailabilityBlock[],
  day: Weekday,
  start: number,
  end: number,
  parents: 1 | 2 | 'any',
): boolean {
  if (blocks.length === 0) return false;
  let cursor = start;
  const dayBlocks = blocks
    .filter((b) => b.day === day && (parents === 'any' || b.parents === parents))
    .sort((a, b) => a.start - b.start);
  for (const b of dayBlocks) {
    if (b.start <= cursor && b.end > cursor) cursor = b.end;
    if (cursor >= end) return true;
  }
  return cursor >= end;
}
