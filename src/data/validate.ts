import type { Catalog, StagedPosting } from '../types.ts';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
// Rough bounding box around Greater Victoria (Sooke to Sidney).
const BOUNDS = { minLat: 48.25, maxLat: 48.75, minLng: -124.0, maxLng: -123.2 };

function isHttpsUrl(s: string): boolean {
  try {
    return new URL(s).protocol === 'https:';
  } catch {
    return false;
  }
}

function validDate(s: string): boolean {
  if (!DATE.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Returns a list of human-readable problems; empty means the catalog is valid. */
export function validateCatalog(c: Catalog): string[] {
  const errors: string[] = [];
  const err = (msg: string) => errors.push(msg);

  const unique = (kind: string, ids: string[]) => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (!id) err(`${kind} has an empty id`);
      if (seen.has(id)) err(`Duplicate ${kind} id: ${id}`);
      seen.add(id);
    }
    return seen;
  };

  const poolIds = unique('pool', c.pools.map((p) => p.id));
  const sessionIds = unique('session', c.sessions.map((s) => s.id));
  const categoryIds = unique('category', c.categories.map((x) => x.id));
  const levelOrder = unique('level', c.levelSchemes.flatMap((s) => s.levels));
  unique('level scheme', c.levelSchemes.map((s) => s.id));
  for (const l of Object.keys(c.levelAliases)) if (!levelOrder.has(l)) err(`Alias for unknown level "${l}"`);
  unique('program', c.programs.map((p) => p.id));

  for (const p of c.pools) {
    if (!p.name || !p.shortName || !p.address) err(`Pool ${p.id}: missing name, short name or address`);
    if (!(p.lat >= BOUNDS.minLat && p.lat <= BOUNDS.maxLat && p.lng >= BOUNDS.minLng && p.lng <= BOUNDS.maxLng)) {
      err(`Pool ${p.id}: coordinates ${p.lat},${p.lng} are outside Greater Victoria`);
    }
    if (!isHttpsUrl(p.website)) err(`Pool ${p.id}: website must be an https URL`);
    if (p.registrationNote !== undefined && !p.registrationNote.trim()) err(`Pool ${p.id}: registrationNote is empty`);
  }

  const validDateTime = (s: string) => DATETIME.test(s) && validDate(s.slice(0, 10));

  const termsById = new Map(c.terms.map((t) => [t.id, t]));
  unique('term', c.terms.map((t) => t.id));
  for (const [i, t] of c.terms.entries()) {
    if (!t.name) err(`Term ${t.id}: missing name`);
    if (!validDate(t.startDate) || !validDate(t.endDate)) err(`Term ${t.id}: invalid start or end date`);
    else if (t.startDate > t.endDate) err(`Term ${t.id}: starts after it ends`);
    if (i > 0 && t.startDate < c.terms[i - 1].startDate) err(`Term ${t.id}: terms must be listed oldest first`);
    for (const [poolId, info] of Object.entries(t.pools ?? {})) {
      if (!poolIds.has(poolId)) err(`Term ${t.id}: unknown pool ${poolId}`);
      const postings: StagedPosting[] = typeof info.expectedPosting === 'string' ? [{ at: info.expectedPosting }] : (info.expectedPosting ?? []);
      for (const step of postings) {
        if (!validDate(step.at) && !validDateTime(step.at)) err(`Term ${t.id}, ${poolId}: expectedPosting must be YYYY-MM-DD or YYYY-MM-DDTHH:MM`);
        for (const cat of step.categories ?? []) if (!categoryIds.has(cat)) err(`Term ${t.id}, ${poolId}: expectedPosting names unknown category ${cat}`);
      }
      if (postings.filter((step) => !step.categories).length > 1) {
        err(`Term ${t.id}, ${poolId}: only one expectedPosting step can leave out categories`);
      }
      if (info.registrationOpens !== undefined && !validDateTime(info.registrationOpens)) {
        err(`Term ${t.id}, ${poolId}: registrationOpens must be YYYY-MM-DDTHH:MM`);
      }
    }
  }

  const sessionsById = new Map(c.sessions.map((s) => [s.id, s]));
  for (const s of c.sessions) {
    if (!poolIds.has(s.poolId)) err(`Session ${s.id}: unknown pool ${s.poolId}`);
    if (!s.termId || !s.termName || !s.name) err(`Session ${s.id}: missing term id, term name or name`);
    const term = termsById.get(s.termId);
    if (!term) err(`Session ${s.id}: term ${s.termId} isn't in terms.ts`);
    else if (term.name !== s.termName) err(`Session ${s.id}: term name "${s.termName}" doesn't match terms.ts ("${term.name}")`);
    if (!validDate(s.startDate) || !validDate(s.endDate)) err(`Session ${s.id}: invalid start or end date`);
    else if (s.startDate > s.endDate) err(`Session ${s.id}: starts after it ends`);
    if (s.registrationOpens !== undefined) {
      if (!validDateTime(s.registrationOpens)) err(`Session ${s.id}: registrationOpens must be YYYY-MM-DDTHH:MM`);
      else if (s.registrationOpens.slice(0, 10) > s.endDate) err(`Session ${s.id}: registration opens after the session ends`);
    }
    if (!isHttpsUrl(s.registrationUrl)) err(`Session ${s.id}: registration URL must be https`);
  }
  const perPoolTerm = new Set<string>();
  for (const s of c.sessions) {
    const key = `${s.poolId}|${s.termId}`;
    if (perPoolTerm.has(key)) err(`Pool ${s.poolId} has two sessions in term ${s.termId}`);
    perPoolTerm.add(key);
  }

  const orders = new Set<number>();
  for (const cat of c.categories) {
    if (!cat.name) err(`Category ${cat.id}: missing name`);
    if (orders.has(cat.order)) err(`Category ${cat.id}: order ${cat.order} is used twice`);
    orders.add(cat.order);
  }

  const closedPools = new Set(c.pools.filter((p) => p.closed).map((p) => p.id));
  for (const p of c.programs) {
    const where = `Program ${p.id} (${p.name})`;
    if (!p.name) err(`${where}: missing name`);
    if (!poolIds.has(p.poolId)) err(`${where}: unknown pool ${p.poolId}`);
    if (!categoryIds.has(p.categoryId)) err(`${where}: unknown category ${p.categoryId}`);
    if (closedPools.has(p.poolId)) err(`${where}: pool ${p.poolId} is closed`);
    const session = sessionsById.get(p.sessionId);
    if (!sessionIds.has(p.sessionId) || !session) err(`${where}: unknown session ${p.sessionId}`);
    else if (session.poolId !== p.poolId) err(`${where}: session ${p.sessionId} belongs to another pool`);
    if (!Number.isInteger(p.ageMinMonths) || !Number.isInteger(p.ageMaxMonths) || p.ageMinMonths < 0) {
      err(`${where}: ages must be whole, non-negative months`);
    } else if (p.ageMinMonths >= p.ageMaxMonths) err(`${where}: ageMinMonths must be below ageMaxMonths`);
    if (p.days.length === 0) err(`${where}: needs at least one day`);
    if (new Set(p.days).size !== p.days.length) err(`${where}: repeated day`);
    if (p.days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) err(`${where}: days must be 0 (Mon) to 6 (Sun)`);
    if (!TIME.test(p.start)) err(`${where}: start must be HH:MM`);
    if (!Number.isInteger(p.durationMin) || p.durationMin <= 0 || p.durationMin > 240) {
      err(`${where}: duration must be 1–240 minutes`);
    } else if (TIME.test(p.start)) {
      const [h, m] = p.start.split(':').map(Number);
      if (h * 60 + m + p.durationMin > 24 * 60) err(`${where}: runs past midnight`);
    }
    if (p.registrationUrl !== undefined && !isHttpsUrl(p.registrationUrl)) err(`${where}: registration URL must be https`);
    if (p.price !== undefined && !(p.price >= 0)) err(`${where}: price must be non-negative`);
    if (p.levels !== undefined) {
      if (p.levels.length === 0) err(`${where}: levels is empty`);
      for (const l of p.levels) if (!levelOrder.has(l)) err(`${where}: level "${l}" isn't in any level scheme`);
    }
    if (p.startDate !== undefined || p.endDate !== undefined) {
      if (!p.startDate || !p.endDate || !validDate(p.startDate) || !validDate(p.endDate)) err(`${where}: needs a valid start and end date`);
      else if (p.startDate > p.endDate) err(`${where}: starts after it ends`);
      else if (session && (p.startDate < session.startDate || p.endDate > session.endDate)) err(`${where}: runs outside its session`);
    }
    if (p.classCount !== undefined && !(Number.isInteger(p.classCount) && p.classCount > 0)) err(`${where}: classCount must be a positive whole number`);
    if (p.spotsLeft !== undefined && !(Number.isInteger(p.spotsLeft) && p.spotsLeft >= 0)) err(`${where}: spotsLeft must be a whole number, 0 or more`);
    if (p.waitlist !== undefined && p.spotsLeft !== 0) err(`${where}: waitlist is only for full classes`);
  }

  return errors;
}
