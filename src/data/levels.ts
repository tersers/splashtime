/**
 * Turns a booking site's class name into a program category and skill levels.
 *
 * Most pools teach the Lifesaving Society's Swim for Life levels, under names
 * like "4 - Octopus", "Preschool 1 (Octopus) 🐙" or "SCP - Swim for Life:
 * Octopus"; all of those become "Preschool 1", so the level filter works across
 * pools. Oak Bay, West Shore and the Y run their own progressions, kept under
 * their own names.
 *
 * `pnpm ingest` fails on a class name that no rule matches or ignores, so a new
 * or renamed class gets looked at instead of silently disappearing.
 */

export type LevelScheme = 'swim-for-life' | 'oak-bay' | 'west-shore' | 'ymca';

export interface Classified {
  categoryId: string;
  levels: string[];
  /** Overrides the category's default. */
  parentInWater?: boolean;
}

interface Rule {
  match: RegExp;
  categoryId: string;
  /** Fixed levels, or levels read from the match. */
  levels: string[] | ((m: RegExpMatchArray) => string[]);
  parentInWater?: boolean;
}

/** Numbers in "5/6", "8 & 9", "7/8/9", "6 & 7", "8, 9 & 10". */
function numbers(s: string): number[] {
  return [...s.matchAll(/\d+/g)].map((m) => Number(m[0]));
}

const swimForLife: Rule[] = [
  { match: /jellyfish/i, categoryId: 'parent-tot', levels: ['Parent & Tot 1'] },
  { match: /goldfish/i, categoryId: 'parent-tot', levels: ['Parent & Tot 2'] },
  { match: /seahorse/i, categoryId: 'parent-tot', levels: ['Parent & Tot 3'] },
  { match: /octopus/i, categoryId: 'preschool', levels: ['Preschool 1'] },
  { match: /\bcrab\b/i, categoryId: 'preschool', levels: ['Preschool 2'] },
  { match: /\borca\b/i, categoryId: 'preschool', levels: ['Preschool 3'] },
  { match: /sea ?lion/i, categoryId: 'preschool', levels: ['Preschool 4'] },
  { match: /narwhal/i, categoryId: 'preschool', levels: ['Preschool 5'] },
  {
    match: /swimmer\s+(\d+(?:\s*(?:\/|&|,)\s*\d+)*)/i,
    categoryId: 'swimmer',
    levels: (m) => numbers(m[1]).map((n) => `Swimmer ${n}`),
  },
  { match: /rookie/i, categoryId: 'swimmer', levels: ['Swimmer 7'] },
  { match: /ranger/i, categoryId: 'swimmer', levels: ['Swimmer 8'] },
  { match: /\bstar\b/i, categoryId: 'swimmer', levels: ['Swimmer 9'] },
];

const oakBay: Rule[] = [
  { match: /^splish splashers$/i, categoryId: 'parent-tot', levels: ['Splish Splashers'] },
  { match: /^bubble blowers$/i, categoryId: 'parent-tot', levels: ['Bubble Blowers'] },
  // "For your toddler to get used to swimming on their own with their instructor."
  { match: /^tiny turtles$/i, categoryId: 'preschool', levels: ['Tiny Turtles'] },
  { match: /^tadpole$/i, categoryId: 'preschool', levels: ['Tadpole'] },
  { match: /^guppy$/i, categoryId: 'preschool', levels: ['Guppy'] },
  { match: /^salamander$/i, categoryId: 'preschool', levels: ['Salamander'] },
  { match: /^otter$/i, categoryId: 'preschool', levels: ['Otter'] },
  { match: /^stingray$/i, categoryId: 'preschool', levels: ['Stingray'] },
  { match: /^dolphin$/i, categoryId: 'preschool', levels: ['Dolphin'] },
  { match: /^oak bay intro swimmer$/i, categoryId: 'swimmer', levels: ['Oak Bay Intro Swimmer'] },
  { match: /^oak bay swim (\d+)$/i, categoryId: 'swimmer', levels: (m) => [`Oak Bay Swim ${m[1]}`] },
];

const westShore: Rule[] = [
  { match: /^aqua babies$/i, categoryId: 'parent-tot', levels: ['Aqua Babies'] },
  { match: /^aqua tots$/i, categoryId: 'parent-tot', levels: ['Aqua Tots'] },
  { match: /^twos - beginner$/i, categoryId: 'parent-tot', levels: ['Twos Beginner'] },
  // "Goal is to phase parent out of the class."
  { match: /^twos - advanced$/i, categoryId: 'preschool', levels: ['Twos Advanced'] },
  // "Swimmers will begin this level with parents in the water."
  { match: /^(level 1 - )?starfish$/i, categoryId: 'preschool', levels: ['Level 1 Starfish'], parentInWater: true },
  { match: /^(level 2 - )?jellyfish$/i, categoryId: 'preschool', levels: ['Level 2 Jellyfish'] },
  { match: /^(level 3 - )?snapper$/i, categoryId: 'preschool', levels: ['Level 3 Snapper'] },
  { match: /^(level 4 - )?dolphin$/i, categoryId: 'preschool', levels: ['Level 4 Dolphin'] },
  { match: /^swim safe (\d+)$/i, categoryId: 'swimmer', levels: (m) => [`Swim Safe ${m[1]}`] },
  { match: /^swim strokes ([\d ,&]+)$/i, categoryId: 'swimmer', levels: (m) => numbers(m[1]).map((n) => `Swim Strokes ${n}`) },
  { match: /^swim strong ([\d ,&]+)$/i, categoryId: 'swimmer', levels: (m) => numbers(m[1]).map((n) => `Swim Strong ${n}`) },
];

/**
 * YMCA Learn to Swim, from names like "WHY Swim Lesson - Saturday 10:00am -
 * Dolphin (6-12yrs)". Prefixed with "Y" because Oak Bay also has a Dolphin.
 */
const ymca: Rule[] = [
  // "0-5yrs, parent participation required."
  { match: /parent and tot/i, categoryId: 'parent-tot', levels: ['Y Parent & Tot'] },
  // Preschool, ages 3–5, in the order the Y's descriptions give.
  { match: /\bbobbers?\b/i, categoryId: 'preschool', levels: ['Y Bobber'] },
  { match: /\bfloaters?\b/i, categoryId: 'preschool', levels: ['Y Floater'] },
  { match: /\bgliders?\b/i, categoryId: 'preschool', levels: ['Y Glider'] },
  { match: /\bdivers?\b/i, categoryId: 'preschool', levels: ['Y Diver'] },
  { match: /\bsurfers?\b/i, categoryId: 'preschool', levels: ['Y Surfer'] },
  { match: /\bjumpers?\b/i, categoryId: 'preschool', levels: ['Y Jumper'] },
  // School age, 6–12.
  { match: /\botter\b/i, categoryId: 'swimmer', levels: ['Y Otter'] },
  { match: /\bseal\b/i, categoryId: 'swimmer', levels: ['Y Seal'] },
  { match: /\bdolphin\b/i, categoryId: 'swimmer', levels: ['Y Dolphin'] },
  { match: /\bswimmer\b/i, categoryId: 'swimmer', levels: ['Y Swimmer'] },
  // "Star 1/Star 2", "Star 3/Star 4".
  { match: /\bstar\s*\d+(?:\s*(?:\/|&|,)\s*(?:star\s*)?\d+)*/i, categoryId: 'swimmer', levels: (m) => numbers(m[0]).map((n) => `Y Star ${n}`) },
];

const rules: Record<LevelScheme, Rule[]> = { 'swim-for-life': swimForLife, 'oak-bay': oakBay, 'west-shore': westShore, ymca };

/** Classes on the swim-lesson pages that aren't group lessons for kids. */
const ignored =
  /private|home ?school|home learn|boost set|super set|practicum|lifeguard|camp|adult|teen|assessment|bronze|leadership|aquafit/i;

/**
 * Each scheme's levels in teaching order. The level picker shows one section
 * per scheme, so names that differ between pools never need matching up.
 */
export const levelSchemes: { id: LevelScheme; name: string; levels: string[] }[] = [
  {
    id: 'swim-for-life',
    name: 'Swim for Life',
    levels: [
      'Parent & Tot 1',
      'Parent & Tot 2',
      'Parent & Tot 3',
      'Preschool 1',
      'Preschool 2',
      'Preschool 3',
      'Preschool 4',
      'Preschool 5',
      ...Array.from({ length: 9 }, (_, i) => `Swimmer ${i + 1}`),
    ],
  },
  {
    id: 'oak-bay',
    name: 'Oak Bay',
    levels: [
      'Splish Splashers',
      'Bubble Blowers',
      'Tiny Turtles',
      'Tadpole',
      'Guppy',
      'Salamander',
      'Otter',
      'Stingray',
      'Dolphin',
      'Oak Bay Intro Swimmer',
      ...Array.from({ length: 9 }, (_, i) => `Oak Bay Swim ${i + 1}`),
    ],
  },
  {
    id: 'west-shore',
    name: 'West Shore',
    levels: [
      'Aqua Babies',
      'Aqua Tots',
      'Twos Beginner',
      'Twos Advanced',
      'Level 1 Starfish',
      'Level 2 Jellyfish',
      'Level 3 Snapper',
      'Level 4 Dolphin',
      ...Array.from({ length: 4 }, (_, i) => `Swim Safe ${i + 1}`),
      ...Array.from({ length: 6 }, (_, i) => `Swim Strokes ${i + 5}`),
      'Swim Strong 11',
      'Swim Strong 12',
    ],
  },
  {
    id: 'ymca',
    name: 'YMCA',
    levels: [
      'Y Parent & Tot',
      'Y Bobber',
      'Y Floater',
      'Y Glider',
      'Y Diver',
      'Y Surfer',
      'Y Jumper',
      'Y Otter',
      'Y Seal',
      'Y Dolphin',
      'Y Swimmer',
      ...Array.from({ length: 6 }, (_, i) => `Y Star ${i + 1}`),
    ],
  },
];

/** Every level, in teaching order within each scheme, for sorting. */
export const levelOrder: string[] = levelSchemes.flatMap((s) => s.levels);

/**
 * The names pools print for Swim for Life levels, which are stored by number.
 * Parents know them from report cards ("Octopus"), so the picker shows and
 * searches both.
 */
export const levelAliases: Record<string, string> = {
  'Parent & Tot 1': 'Jellyfish',
  'Parent & Tot 2': 'Goldfish',
  'Parent & Tot 3': 'Seahorse',
  'Preschool 1': 'Octopus',
  'Preschool 2': 'Crab',
  'Preschool 3': 'Orca',
  'Preschool 4': 'Sea Lion',
  'Preschool 5': 'Narwhal',
  'Swimmer 7': 'Rookie Patrol',
  'Swimmer 8': 'Ranger Patrol',
  'Swimmer 9': 'Star Patrol',
};

/** Tidies a booking-site name: emoji, doubled spaces, "4- Octopus". */
export function cleanName(name: string): string {
  return name
    .replace(/[^\p{L}\p{N}\s&/,:()'.-]/gu, '')
    .replace(/\s*-\s*/g, ' - ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Category and levels for a class name, `'ignore'` for classes that aren't kids'
 * group lessons, or `null` when no rule knows the name.
 */
export function classify(scheme: LevelScheme, rawName: string): Classified | 'ignore' | null {
  const name = cleanName(rawName);
  if (ignored.test(name)) return 'ignore';
  const levels: string[] = [];
  const categories = new Set<string>();
  let parentInWater: boolean | undefined;
  for (const rule of rules[scheme]) {
    const m = name.match(rule.match);
    if (!m) continue;
    categories.add(rule.categoryId);
    for (const l of typeof rule.levels === 'function' ? rule.levels(m) : rule.levels) if (!levels.includes(l)) levels.push(l);
    if (rule.parentInWater !== undefined) parentInWater = rule.parentInWater;
  }
  // A name spanning two categories (none seen yet) needs a human to decide.
  if (levels.length === 0 || categories.size !== 1) return null;
  const known = levelSchemes.find((s) => s.id === scheme)!.levels;
  if (levels.some((l) => !known.includes(l))) return null;
  levels.sort((a, b) => levelOrder.indexOf(a) - levelOrder.indexOf(b));
  return { categoryId: [...categories][0], levels, ...(parentInWater !== undefined && { parentInWater }) };
}
