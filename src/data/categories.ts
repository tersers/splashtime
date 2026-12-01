import type { ProgramCategory } from '../types.ts';

export const categories: ProgramCategory[] = [
  { id: 'parent-tot', name: 'Parent & Tot', order: 0, parentInWater: true },
  { id: 'preschool', name: 'Preschool', order: 1, parentInWater: false },
  { id: 'swimmer', name: 'Swimmer', order: 2, parentInWater: false },
];

/** Templates used by the mock schedule; real data will carry these per program. */
export interface LevelTemplate {
  name: string;
  categoryId: string;
  level?: string;
  ageMinMonths: number;
  ageMaxMonths: number;
  durationMin: number;
  pricePerClass: number;
}

export const levelTemplates: LevelTemplate[] = [
  { name: 'Parent & Tot 1', categoryId: 'parent-tot', level: 'Parent & Tot 1', ageMinMonths: 4, ageMaxMonths: 12, durationMin: 30, pricePerClass: 8.5 },
  { name: 'Parent & Tot 2', categoryId: 'parent-tot', level: 'Parent & Tot 2', ageMinMonths: 12, ageMaxMonths: 24, durationMin: 30, pricePerClass: 8.5 },
  { name: 'Parent & Tot 3', categoryId: 'parent-tot', level: 'Parent & Tot 3', ageMinMonths: 24, ageMaxMonths: 30, durationMin: 30, pricePerClass: 8.5 },
  { name: 'Preschool 1', categoryId: 'preschool', level: 'Preschool 1', ageMinMonths: 24, ageMaxMonths: 72, durationMin: 30, pricePerClass: 10 },
  { name: 'Preschool 2', categoryId: 'preschool', level: 'Preschool 2', ageMinMonths: 30, ageMaxMonths: 72, durationMin: 30, pricePerClass: 10 },
  { name: 'Preschool 3', categoryId: 'preschool', level: 'Preschool 3', ageMinMonths: 36, ageMaxMonths: 72, durationMin: 30, pricePerClass: 10 },
  { name: 'Preschool 4', categoryId: 'preschool', level: 'Preschool 4', ageMinMonths: 36, ageMaxMonths: 72, durationMin: 30, pricePerClass: 10 },
  { name: 'Preschool 5', categoryId: 'preschool', level: 'Preschool 5', ageMinMonths: 36, ageMaxMonths: 72, durationMin: 30, pricePerClass: 10 },
  { name: 'Swimmer 1', categoryId: 'swimmer', level: 'Swimmer 1', ageMinMonths: 60, ageMaxMonths: 156, durationMin: 30, pricePerClass: 11 },
  { name: 'Swimmer 2', categoryId: 'swimmer', level: 'Swimmer 2', ageMinMonths: 60, ageMaxMonths: 156, durationMin: 30, pricePerClass: 11 },
  { name: 'Swimmer 3', categoryId: 'swimmer', level: 'Swimmer 3', ageMinMonths: 60, ageMaxMonths: 156, durationMin: 45, pricePerClass: 12 },
  { name: 'Swimmer 4', categoryId: 'swimmer', level: 'Swimmer 4', ageMinMonths: 60, ageMaxMonths: 156, durationMin: 45, pricePerClass: 12 },
  { name: 'Swimmer 5', categoryId: 'swimmer', level: 'Swimmer 5', ageMinMonths: 60, ageMaxMonths: 156, durationMin: 45, pricePerClass: 13 },
  { name: 'Swimmer 6', categoryId: 'swimmer', level: 'Swimmer 6', ageMinMonths: 60, ageMaxMonths: 156, durationMin: 60, pricePerClass: 13 },
];
