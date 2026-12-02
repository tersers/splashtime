import type { AvailabilityBlock, CategoryPreference, Child, Weekday } from '../types';
import { newChild, type AppState } from '../state';

/**
 * Share links carry the whole plan in the URL fragment (after "#"), which
 * browsers never send to a server. The plan is JSON, deflated and
 * base64url-encoded, behind a version prefix: `#plan=1.<data>`.
 *
 * The postal code and location are left out: a link tends to get pasted into
 * group chats, and they only sort the pool list.
 */

const PREFIX = 'plan=';
const VERSION = '1';
/** Longest fragment we'll try to read; real plans are a few hundred characters. */
const MAX_FRAGMENT = 6000;

/**
 * One swimmer: name, birth year, birth month, preference, level, color, picked
 * class key, and needs supervision (null: the age-based default; absent in older links).
 */
type SharedKid = [string, number | null, number | null, CategoryPreference, string | null, string, string | null, (boolean | null)?];
/** One availability block: day, start, end, parents. */
type SharedBlock = [number, number, number, number];

interface SharedPlan {
  t: string | null;
  p: string[];
  k: SharedKid[];
  a: SharedBlock[];
  /** Two parents painting availability. */
  pp?: 2;
}

/** The parts of the app state a share link carries. */
export type PlanState = Pick<AppState, 'termId' | 'selectedPoolIds' | 'children' | 'selections' | 'availability' | 'paintParents'>;

export function toPlan(s: PlanState): SharedPlan {
  return {
    t: s.termId,
    p: s.selectedPoolIds,
    k: s.children.map((c) => [
      c.name,
      c.birthYear,
      c.birthMonth,
      c.preference,
      c.level,
      c.color,
      s.selections[c.id] ?? null,
      c.needsSupervision ?? null,
    ]),
    a: s.availability.map((b) => [b.day, b.start, b.end, b.parents]),
    ...(s.paintParents === 2 ? { pp: 2 as const } : {}),
  };
}

const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const str = (v: unknown, max: number): string | null => (typeof v === 'string' && v.length <= max ? v : null);

/**
 * Rebuilds a plan from untrusted link data. Anything malformed is dropped
 * rather than trusted: pools must exist, colors must be plain hex colors.
 */
export function fromPlan(raw: unknown, knownPools: ReadonlySet<string>): PlanState | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  if (!Array.isArray(p.k) || p.k.length === 0 || p.k.length > 12) return null;

  const children: Child[] = [];
  const selections: Record<string, string> = {};
  for (const k of p.k) {
    if (!Array.isArray(k)) return null;
    const [name, year, month, pref, level, color, pick, supervise] = k as unknown[];
    const child = newChild(children.length, children.map((c) => c.color));
    child.name = str(name, 60) ?? '';
    child.birthYear = isInt(year, 1990, 2100) ? year : null;
    child.birthMonth = isInt(month, 1, 12) ? month : null;
    child.preference = pref === 'younger' || pref === 'older' ? pref : null;
    child.level = str(level, 120);
    child.needsSupervision = typeof supervise === 'boolean' ? supervise : null;
    if (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)) child.color = color;
    const key = str(pick, 400);
    if (key) selections[child.id] = key;
    children.push(child);
  }

  const availability: AvailabilityBlock[] = [];
  if (Array.isArray(p.a)) {
    for (const b of p.a.slice(0, 500)) {
      if (!Array.isArray(b)) continue;
      const [day, start, end, parents] = b as unknown[];
      if (isInt(day, 0, 6) && isInt(start, 0, 1440) && isInt(end, 0, 1440) && start < end && (parents === 1 || parents === 2))
        availability.push({ day: day as Weekday, start, end, parents });
    }
  }

  return {
    termId: str(p.t, 120),
    selectedPoolIds: Array.isArray(p.p) ? [...new Set(p.p.filter((id): id is string => typeof id === 'string' && knownPools.has(id)))] : [],
    children,
    selections,
    availability,
    paintParents: p.pp === 2 ? 2 : 1,
  };
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): Uint8Array {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** The fragment for a plan, without the leading "#". */
export async function encodePlan(s: PlanState): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(toPlan(s)));
  return `${PREFIX}${VERSION}.${toBase64Url(await pipe(json, new CompressionStream('deflate-raw')))}`;
}

/** True when a URL fragment looks like a share link, even one we can't read. */
export function isPlanFragment(hash: string): boolean {
  return hash.replace(/^#/, '').startsWith(PREFIX);
}

/** Reads a URL fragment (with or without "#"); null when it isn't a readable plan. */
export async function decodePlan(hash: string, knownPools: ReadonlySet<string>): Promise<PlanState | null> {
  const frag = hash.replace(/^#/, '');
  if (!frag.startsWith(PREFIX) || frag.length > MAX_FRAGMENT) return null;
  const [version, data] = frag.slice(PREFIX.length).split('.', 2);
  if (version !== VERSION || !data) return null;
  try {
    const json = await pipe(fromBase64Url(data), new DecompressionStream('deflate-raw'));
    return fromPlan(JSON.parse(new TextDecoder().decode(json)), knownPools);
  } catch {
    return null;
  }
}

/** A full link to the current page that opens this plan. */
export async function planUrl(s: PlanState, base = location.href): Promise<string> {
  const url = new URL(base);
  url.hash = await encodePlan(s);
  return url.toString();
}
