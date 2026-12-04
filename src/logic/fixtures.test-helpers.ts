import type { Catalog, Child, Program, Weekday } from '../types';
import { CatalogIndex, groupSections, type ClassGroup } from './model';

export const testCatalog: Catalog = {
  pools: [
    { id: 'a', name: 'Pool A', shortName: 'A', address: '1 A St', lat: 48.43, lng: -123.36, website: 'https://a.example' },
    { id: 'b', name: 'Pool B', shortName: 'B', address: '2 B St', lat: 48.45, lng: -123.4, website: 'https://b.example' },
  ],
  sessions: [
    { id: 'a-w', poolId: 'a', termId: 'w', termName: 'Winter', name: 'Winter', startDate: '2027-01-04', endDate: '2027-03-14', registrationOpens: '2026-12-08T07:00', registrationUrl: 'https://a.example/reg' },
    { id: 'b-w', poolId: 'b', termId: 'w', termName: 'Winter', name: 'Winter', startDate: '2027-01-09', endDate: '2027-03-14', registrationOpens: '2026-12-08T07:00', registrationUrl: 'https://b.example/reg' },
  ],
  categories: [
    { id: 'tot', name: 'Parent & Tot', order: 0, parentInWater: true },
    { id: 'pre', name: 'Preschool', order: 1, parentInWater: false },
  ],
  programs: [],
  terms: [{ id: 'w', name: 'Winter', startDate: '2027-01-04', endDate: '2027-03-14' }],
  levelSchemes: [
    { id: 'sfl', name: 'Swim for Life', levels: ['Parent & Tot 3', 'Preschool 1', 'Preschool 2', 'Preschool 3', 'Swimmer 1', 'Swimmer 2'] },
    { id: 'ob', name: 'Oak Bay', levels: ['Tadpole', 'Guppy'] },
  ],
  levelAliases: { 'Preschool 1': 'Octopus' },
};

export const idx = new CatalogIndex(testCatalog);

let n = 0;
export function prog(p: Partial<Program> & { start: string; days: Weekday[] }): Program {
  n++;
  return {
    id: `p${n}`,
    name: p.name ?? `Class ${n}`,
    poolId: 'a',
    sessionId: 'a-w',
    categoryId: 'pre',
    ageMinMonths: 24,
    ageMaxMonths: 72,
    durationMin: 30,
    ...p,
  };
}

export function group(p: Partial<Program> & { start: string; days: Weekday[] }): ClassGroup {
  return groupSections([prog(p)], idx)[0];
}

export function child(p: Partial<Child> = {}): Child {
  return {
    id: `c${++n}`,
    name: '',
    birthYear: 2024,
    birthMonth: 1,
    preference: null,
    level: null,
    color: '#000',
    needsSupervision: null,
    ...p,
  };
}
