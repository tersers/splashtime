import type { DateString, LocalDateTimeString, TimeString, Weekday } from '../../src/types.ts';
import type { LevelScheme } from '../../src/data/levels.ts';

/** One course as a booking site lists it, before it's matched to a level or term. */
export interface RawClass {
  poolId: string;
  /** The booking site's name for the class, untouched. */
  name: string;
  courseCode: string;
  /** First and last class. */
  startDate: DateString;
  endDate: DateString;
  days: Weekday[];
  start: TimeString;
  durationMin: number;
  /** Inclusive lower and exclusive upper bound, in months. */
  ageMinMonths: number;
  ageMaxMonths: number;
  price?: number;
  classCount?: number;
  registrationUrl?: string;
  registrationOpens?: LocalDateTimeString;
  /** Spaces left when the booking site says; 0 means full. */
  spotsLeft?: number;
  /** For a full class: whether its waitlist is open, when the booking site says. */
  waitlist?: boolean;
}

/** Where a pool's classes come from. */
export type Source =
  | {
      platform: 'perfectmind';
      /** e.g. `esquimalt.perfectmind.com` */
      host: string;
      /** The number in every URL, e.g. `22948`. */
      org: string;
      /** Swim lesson calendars, from the site's "Programs & Activities" page. */
      calendarIds: string[];
      scheme: LevelScheme;
    }
  | {
      platform: 'activenet';
      /** The path segment after the host, e.g. `saanich`. */
      org: string;
      /** Matches the site's location label for this pool. */
      location: RegExp;
      /** Matches the names of this pool's lesson classes among the site's "swim" search results. */
      names: RegExp;
      scheme: LevelScheme;
    }
  | {
      platform: 'intelligenz';
      /** e.g. `https://explore.wspr.ca/Westshore` */
      base: string;
      /** Category to crawl from, e.g. `pro_aqu_swi-les`. */
      root: string;
      /** Matches the venue column for this pool. */
      venue: RegExp;
      scheme: LevelScheme;
    };

export interface PoolSource {
  source: Source;
  /** Where the "Register" button sends people when a class has no link of its own. */
  registrationUrl: string;
}
