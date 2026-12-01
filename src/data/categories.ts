import type { ProgramCategory } from '../types.ts';

export const categories: ProgramCategory[] = [
  { id: 'parent-tot', name: 'Parent & Tot', order: 0, parentInWater: true },
  { id: 'preschool', name: 'Preschool', order: 1, parentInWater: false },
  { id: 'swimmer', name: 'Swimmer', order: 2, parentInWater: false },
];
