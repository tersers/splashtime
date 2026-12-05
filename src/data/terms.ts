import type { TermConfig } from '../types.ts';

/**
 * The terms in the term picker, oldest first. To roll out a new season, add an
 * entry here and run `pnpm ingest`: it fetches every pool's classes whose first
 * class falls in the term, and pools with none show as "not posted yet".
 *
 * `pools` holds what the booking sites don't publish: when a schedule is due
 * online (shown on greyed-out pools) and when registration opens (Active
 * Communities and Intelligenz publish this, PerfectMind doesn't).
 */
export const terms: TermConfig[] = [
  {
    id: 'winter-2027',
    name: 'Winter 2027',
    startDate: '2027-01-04',
    endDate: '2027-03-14',
    pools: {
      'juan-de-fuca': {
        expectedPosting: [
          { at: '2026-12-07T12:00', categories: ['parent-tot', 'preschool'], label: 'preschool' },
          { at: '2026-12-08T12:00', label: 'other programs' },
        ],
      },
    },
  },
];
