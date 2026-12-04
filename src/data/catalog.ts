import type { Catalog, Program, Session } from '../types.ts';
import { categories } from './categories.ts';
import { levelAliases, levelSchemes } from './levels.ts';
import { pools } from './pools.ts';
import schedule from './schedule.json' with { type: 'json' };
import { terms } from './terms.ts';

/** Classes fetched from the pools' booking sites by `pnpm ingest`. */
export const catalog: Catalog = {
  pools,
  sessions: schedule.sessions as Session[],
  categories,
  programs: schedule.programs as Program[],
  terms,
  levelSchemes,
  levelAliases,
};
