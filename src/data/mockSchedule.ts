/**
 * Mock schedule generator. Pool names and locations are real; the lesson
 * times below are made up until real programming data is loaded. The output
 * is deterministic (seeded), so the app and tests always see the same data.
 */
import type { Program, Session, Weekday } from '../types.ts';
import { levelTemplates, type LevelTemplate } from './categories.ts';
import { pools } from './pools.ts';
import { countOccurrences } from '../logic/time.ts';

interface TermTemplate {
  termId: string;
  termName: string;
  code: string;
  /** Per-pool start/end dates and registration opening. */
  perPool: Record<string, { start: string; end: string; opens: string }>;
}

const terms: TermTemplate[] = [
  {
    termId: 'winter-2027',
    termName: 'Winter 2027',
    code: 'W27',
    perPool: {
      commonwealth: { start: '2027-01-04', end: '2027-03-14', opens: '2026-12-08T07:00' },
      'gordon-head': { start: '2027-01-04', end: '2027-03-14', opens: '2026-12-08T07:00' },
      crystal: { start: '2027-01-05', end: '2027-03-13', opens: '2026-12-09T08:30' },
      'oak-bay': { start: '2027-01-09', end: '2027-03-14', opens: '2026-12-10T09:00' },
      esquimalt: { start: '2027-01-06', end: '2027-03-12', opens: '2026-12-09T08:00' },
      'juan-de-fuca': { start: '2027-01-04', end: '2027-03-14', opens: '2026-12-07T09:00' },
      panorama: { start: '2027-01-07', end: '2027-03-14', opens: '2026-12-08T09:00' },
      seaparc: { start: '2027-01-05', end: '2027-03-13', opens: '2026-12-08T09:00' },
    },
  },
  {
    termId: 'spring-2027',
    termName: 'Spring 2027',
    code: 'S27',
    perPool: {
      commonwealth: { start: '2027-04-05', end: '2027-06-13', opens: '2027-03-09T07:00' },
      'gordon-head': { start: '2027-04-05', end: '2027-06-13', opens: '2027-03-09T07:00' },
      crystal: { start: '2027-04-06', end: '2027-06-12', opens: '2027-03-10T08:30' },
      'oak-bay': { start: '2027-04-10', end: '2027-06-13', opens: '2027-03-11T09:00' },
      esquimalt: { start: '2027-04-07', end: '2027-06-11', opens: '2027-03-10T08:00' },
      'juan-de-fuca': { start: '2027-04-05', end: '2027-06-13', opens: '2027-03-08T09:00' },
      panorama: { start: '2027-04-08', end: '2027-06-13', opens: '2027-03-09T09:00' },
      seaparc: { start: '2027-04-06', end: '2027-06-12', opens: '2027-03-09T09:00' },
    },
  },
];

interface SlotPattern {
  days: Weekday[];
  times: string[];
  lanes: [number, number];
  pick: (t: LevelTemplate) => boolean;
}

const isTotOrEarlyPreschool = (t: LevelTemplate) =>
  t.categoryId === 'parent-tot' || t.name === 'Preschool 1' || t.name === 'Preschool 2';
const isSchoolAge = (t: LevelTemplate) => t.categoryId !== 'parent-tot';
const anything = () => true;

const patterns: SlotPattern[] = [
  { days: [1, 3], times: ['09:30', '10:00', '10:30', '11:00'], lanes: [1, 2], pick: isTotOrEarlyPreschool },
  { days: [0, 2], times: ['09:30', '10:00', '10:30'], lanes: [1, 1], pick: isTotOrEarlyPreschool },
  { days: [0, 2], times: ['15:30', '16:00', '16:30', '17:00', '17:30', '18:00', '18:30'], lanes: [1, 3], pick: isSchoolAge },
  { days: [1, 3], times: ['15:30', '16:00', '16:30', '17:00', '17:30', '18:00', '18:30'], lanes: [1, 3], pick: isSchoolAge },
  { days: [4], times: ['16:00', '16:30', '17:00', '17:30'], lanes: [1, 2], pick: anything },
  { days: [5], times: ['08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00'], lanes: [2, 3], pick: anything },
  { days: [6], times: ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30'], lanes: [1, 3], pick: anything },
];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildMockSchedule(): { sessions: Session[]; programs: Program[] } {
  const sessions: Session[] = [];
  const programs: Program[] = [];

  for (const term of terms) {
    for (const pool of pools) {
      const dates = term.perPool[pool.id];
      const session: Session = {
        id: `${pool.id}-${term.termId}`,
        poolId: pool.id,
        termId: term.termId,
        termName: term.termName,
        name: `${term.termName} Swim Lessons`,
        startDate: dates.start,
        endDate: dates.end,
        registrationOpens: dates.opens,
        registrationUrl: pool.website,
      };
      sessions.push(session);

      const rand = rng(hash(session.id));
      const poolCode = pool.id.replace(/[^a-z]/g, '').slice(0, 3).toUpperCase();
      let n = 0;
      for (const pattern of patterns) {
        if (rand() < 0.15) continue; // not every pool runs every pattern
        const choices = levelTemplates.filter(pattern.pick);
        for (const time of pattern.times) {
          if (rand() < 0.3) continue;
          const [lo, hi] = pattern.lanes;
          const lanes = lo + Math.floor(rand() * (hi - lo + 1));
          const used = new Set<string>();
          for (let lane = 0; lane < lanes; lane++) {
            const tpl = choices[Math.floor(rand() * choices.length)];
            if (used.has(tpl.name)) continue;
            used.add(tpl.name);
            const copies = rand() < 0.12 ? 2 : 1; // identical parallel sections
            for (let c = 0; c < copies; c++) {
              n++;
              const classes = countOccurrences(dates.start, dates.end, pattern.days);
              programs.push({
                id: `${session.id}-${n}`,
                name: tpl.name,
                poolId: pool.id,
                sessionId: session.id,
                categoryId: tpl.categoryId,
                level: tpl.level,
                ageMinMonths: tpl.ageMinMonths,
                ageMaxMonths: tpl.ageMaxMonths,
                days: [...pattern.days],
                start: time,
                durationMin: tpl.durationMin,
                courseCode: `${poolCode}${term.code}-${String(1000 + n)}`,
                price: Math.round(tpl.pricePerClass * classes * 100) / 100,
              });
            }
          }
        }
      }
    }
  }
  return { sessions, programs };
}

