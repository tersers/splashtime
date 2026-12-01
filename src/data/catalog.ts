import type { Catalog } from '../types.ts';
import { categories } from './categories.ts';
import { buildMockSchedule } from './mockSchedule.ts';
import { pools } from './pools.ts';

const { sessions, programs } = buildMockSchedule();

export const catalog: Catalog = {
  pools,
  sessions,
  categories,
  programs,
  isSample: true,
};
