/** 0 = Monday … 6 = Sunday (weeks start on Monday, like most Canadian rec guides). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** `YYYY-MM-DD`, a calendar date in Victoria local time. */
export type DateString = string;
/** `YYYY-MM-DDTHH:MM`, a wall-clock time in Victoria local time. */
export type LocalDateTimeString = string;
/** `HH:MM`, 24-hour wall-clock time. */
export type TimeString = string;

export interface Pool {
  id: string;
  name: string;
  /** Short label for calendar cards. */
  shortName: string;
  address: string;
  lat: number;
  lng: number;
  website: string;
  /** Set when the pool no longer runs lessons, e.g. "Closed for good in September 2026". */
  closed?: string;
  /** Who can register, when it's not everyone; shown on each pick, e.g. "Lessons are for YMCA-YWCA members only." */
  registrationNote?: string;
}

/** A season of programs at one pool (e.g. Winter 2027 at Oak Bay). */
export interface Session {
  id: string;
  poolId: string;
  /** Groups per-pool sessions across the region, e.g. `winter-2027`. */
  termId: string;
  termName: string;
  name: string;
  startDate: DateString;
  endDate: DateString;
  /** Unknown when the booking site doesn't publish it and terms.ts doesn't say. */
  registrationOpens?: LocalDateTimeString;
  registrationUrl: string;
}

export interface ProgramCategory {
  id: string;
  name: string;
  /** Younger to older. */
  order: number;
  parentInWater: boolean;
}

export interface Program {
  id: string;
  name: string;
  poolId: string;
  sessionId: string;
  categoryId: string;
  /**
   * Skill levels the class covers, for the level filter. Usually one; a combined
   * class (e.g. "Sea Lion & Narwhal") lists each.
   */
  levels?: string[];
  /** Inclusive lower bound, in months. */
  ageMinMonths: number;
  /** Exclusive upper bound, in months (e.g. "up to 2.5 years" = 30). */
  ageMaxMonths: number;
  days: Weekday[];
  start: TimeString;
  durationMin: number;
  /** Defaults to the category's value. */
  parentInWater?: boolean;
  /** Overrides the session's registration URL. */
  registrationUrl?: string;
  courseCode?: string;
  /** CAD, for the whole course. */
  price?: number;
  /** First and last class; default to the session's. Some classes start mid-term. */
  startDate?: DateString;
  endDate?: DateString;
  /** Number of classes, when the booking site says (it skips holidays). */
  classCount?: number;
  /**
   * Spaces left at the last refresh, when the booking site says; 0 means full.
   * Missing when unknown (e.g. before registration opens on some sites).
   */
  spotsLeft?: number;
  /** For a full class: whether its waitlist is open, when the booking site says. */
  waitlist?: boolean;
}

export interface Catalog {
  pools: Pool[];
  sessions: Session[];
  categories: ProgramCategory[];
  programs: Program[];
  /** Terms offered in the term picker, oldest first. */
  terms: TermConfig[];
  /** Level naming schemes (one per section in the level picker), each in teaching order. */
  levelSchemes: LevelSchemeInfo[];
  /** Other names a level goes by, e.g. "Preschool 1" → "Octopus". */
  levelAliases: Record<string, string>;
}

/** A family of level names some pools share, e.g. Swim for Life. */
export interface LevelSchemeInfo {
  id: string;
  name: string;
  /** In teaching order. */
  levels: string[];
}

/** One season in the term picker (src/data/terms.ts). */
export interface TermConfig {
  /** e.g. `winter-2027`. */
  id: string;
  /** e.g. "Winter 2027". */
  name: string;
  /**
   * The term's span, shown beside the picker. A class belongs to the term when
   * its first class falls between a week before `startDate` and `endDate`.
   */
  startDate: DateString;
  endDate: DateString;
  /** Per-pool facts the booking sites don't publish. Keyed by pool id. */
  pools?: Record<string, PoolTermInfo>;
}

export interface PoolTermInfo {
  /**
   * When the pool says this term's schedule goes online, if it hasn't yet: a
   * date, a Victoria wall-clock `YYYY-MM-DDTHH:MM`, or a list of those for
   * pools that post some programs before others.
   */
  expectedPosting?: DateString | LocalDateTimeString | StagedPosting[];
  /** When registration opens, for booking sites that don't publish it. */
  registrationOpens?: LocalDateTimeString;
}

/** One step of a schedule that goes online in stages. */
export interface StagedPosting {
  /** A date or a Victoria wall-clock `YYYY-MM-DDTHH:MM`. */
  at: DateString | LocalDateTimeString;
  /** Category ids posted then; omitted means every category no other step names. */
  categories?: string[];
  /** What the pool calls this group, e.g. "preschool". Defaults to "other programs". */
  label?: string;
}

export type CategoryPreference = 'younger' | 'older' | null;

export interface Child {
  id: string;
  name: string;
  birthYear: number | null;
  /** 1–12 */
  birthMonth: number | null;
  preference: CategoryPreference;
  /** Their swim level, as the catalog names it. Picks classes with, or instead of, an age. */
  level: string | null;
  color: string;
  /**
   * Needs an adult watching them while out of the water. Null follows the
   * default (under SUPERVISE_UNDER_YEARS); saved plans from before may lack it.
   */
  needsSupervision: boolean | null;
}

export interface AvailabilityBlock {
  day: Weekday;
  /** Minutes after midnight, inclusive. */
  start: number;
  /** Minutes after midnight, exclusive. */
  end: number;
  parents: 1 | 2;
}
