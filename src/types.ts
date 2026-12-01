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
  registrationOpens: LocalDateTimeString;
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
  level?: string;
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
}

export interface Catalog {
  pools: Pool[];
  sessions: Session[];
  categories: ProgramCategory[];
  programs: Program[];
  /** True while the schedule is mock data. */
  isSample: boolean;
}

export type CategoryPreference = 'younger' | 'older' | null;

export interface Child {
  id: string;
  name: string;
  birthYear: number | null;
  /** 1–12 */
  birthMonth: number | null;
  preference: CategoryPreference;
  level: string | null;
  color: string;
}

export interface AvailabilityBlock {
  day: Weekday;
  /** Minutes after midnight, inclusive. */
  start: number;
  /** Minutes after midnight, exclusive. */
  end: number;
  parents: 1 | 2;
}
