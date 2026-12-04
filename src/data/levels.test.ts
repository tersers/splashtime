import { describe, expect, it } from 'vitest';
import { classify, levelAliases, levelOrder } from './levels.ts';

describe('classify', () => {
  it('reads Swim for Life names however each site writes them', () => {
    expect(classify('swim-for-life', '4- Octopus')).toEqual({ categoryId: 'preschool', levels: ['Preschool 1'] });
    expect(classify('swim-for-life', 'Preschool 1 (Octopus) 🐙')).toEqual({ categoryId: 'preschool', levels: ['Preschool 1'] });
    expect(classify('swim-for-life', 'SCP - Swim for Life: Octopus')).toEqual({ categoryId: 'preschool', levels: ['Preschool 1'] });
    expect(classify('swim-for-life', '8 -  Narwhal')).toEqual({ categoryId: 'preschool', levels: ['Preschool 5'] });
    expect(classify('swim-for-life', '3 - Seahorse')).toEqual({ categoryId: 'parent-tot', levels: ['Parent & Tot 3'] });
  });

  it('gives combined classes every level they cover', () => {
    expect(classify('swim-for-life', 'GH - Swim for Life: Sea Lion & Narwhal')).toEqual({
      categoryId: 'preschool',
      levels: ['Preschool 4', 'Preschool 5'],
    });
    expect(classify('swim-for-life', 'Parent and Tot 1/2 (Jellyfish/ Goldfish)')).toEqual({
      categoryId: 'parent-tot',
      levels: ['Parent & Tot 1', 'Parent & Tot 2'],
    });
    expect(classify('swim-for-life', 'SCP - Ranger & Star Patrol: Swimmer 8 & 9')).toEqual({
      categoryId: 'swimmer',
      levels: ['Swimmer 8', 'Swimmer 9'],
    });
    expect(classify('swim-for-life', 'LSS Swimmer 7 - Rookie Patrol')).toEqual({ categoryId: 'swimmer', levels: ['Swimmer 7'] });
  });

  it('ignores classes that are not kids’ group lessons', () => {
    for (const name of ['SCP - Private Lesson (All Levels)', 'SCP - Homeschool Lessons (Swimmer 1 - 3)', 'Boost Set - Swimmer 1', 'GH - Teen & Adult 1 - Beginner', 'Lifeguard Academy']) {
      expect(classify('swim-for-life', name)).toBe('ignore');
    }
  });

  it('keeps Oak Bay and West Shore levels under their own names', () => {
    expect(classify('oak-bay', 'TADPOLE')).toEqual({ categoryId: 'preschool', levels: ['Tadpole'] });
    expect(classify('oak-bay', 'OAK BAY SWIM 3')).toEqual({ categoryId: 'swimmer', levels: ['Oak Bay Swim 3'] });
    expect(classify('west-shore', 'Jellyfish')).toEqual({ categoryId: 'preschool', levels: ['Level 2 Jellyfish'] });
    expect(classify('west-shore', 'Starfish')).toEqual({ categoryId: 'preschool', levels: ['Level 1 Starfish'], parentInWater: true });
    expect(classify('west-shore', 'Swim Strokes 8, 9 & 10')).toEqual({
      categoryId: 'swimmer',
      levels: ['Swim Strokes 8', 'Swim Strokes 9', 'Swim Strokes 10'],
    });
  });

  it('reads YMCA Learn to Swim names, and ignores the Y\'s adult classes', () => {
    expect(classify('ymca', 'WHY Swim Lesson - Saturday 10:30am - Bobber  (3-5yrs)')).toEqual({ categoryId: 'preschool', levels: ['Y Bobber'] });
    expect(classify('ymca', 'WHY Swim Lesson - Sunday 9:00am - Divers (3-5yrs)')).toEqual({ categoryId: 'preschool', levels: ['Y Diver'] });
    expect(classify('ymca', 'WHY Swim Lesson - Saturday 10:00am - Dolphin (6-12yrs)')).toEqual({ categoryId: 'swimmer', levels: ['Y Dolphin'] });
    expect(classify('ymca', 'WHY Swim Lesson - Wednesday 6:00pm - Swimmer (6-12yrs)')).toEqual({ categoryId: 'swimmer', levels: ['Y Swimmer'] });
    expect(classify('ymca', 'WHY Swim Lesson - Wednesday 6:30pm - Star 3/Star 4 (6-12yrs)')).toEqual({
      categoryId: 'swimmer',
      levels: ['Y Star 3', 'Y Star 4'],
    });
    expect(classify('ymca', 'WHY Parent and Tot Swim Lesson - Wednesday 9:15am')).toEqual({ categoryId: 'parent-tot', levels: ['Y Parent & Tot'] });
    expect(classify('ymca', 'WHY Adult/Teen Beginner Swim Lesson - Monday 6:30pm')).toBe('ignore');
  });

  it('returns null for names it does not know, so ingest stops', () => {
    expect(classify('swim-for-life', 'Mermaid Academy')).toBeNull();
    expect(classify('oak-bay', 'Octopus')).toBeNull();
    expect(classify('ymca', 'Octopus')).toBeNull();
  });
});

describe('level schemes', () => {
  it('give every level one scheme, and aliases only to known levels', () => {
    expect(new Set(levelOrder).size).toBe(levelOrder.length);
    for (const l of Object.keys(levelAliases)) expect(levelOrder).toContain(l);
  });
});
