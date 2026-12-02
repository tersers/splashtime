import type { PoolSource } from './types.ts';

/**
 * Where each pool's swim lessons are published. A pool missing here (closed,
 * or not wired up yet) never has a schedule and shows as unavailable.
 *
 * PerfectMind calendar ids come from the site's "Programs & Activities" page
 * (`/<org>/Clients/BookMe4?widgetId=15f6af07-39c5-473e-b053-96653f77a406`):
 * list only the kids' group-lesson calendars.
 */
export const sources: Record<string, PoolSource> = {
  commonwealth: {
    source: { platform: 'activenet', org: 'saanich', location: /Saanich Commonwealth Place/i, names: /^\s*(SCP|GH)\s*-/i, scheme: 'swim-for-life' },
    registrationUrl: 'https://anc.ca.apm.activecommunities.com/saanich/activity/search?onlineSiteId=0&activity_select_param=2&activity_keyword=swim%20for%20life&viewMode=list',
  },
  'gordon-head': {
    source: { platform: 'activenet', org: 'saanich', location: /Gordon Head Rec/i, names: /^\s*(SCP|GH)\s*-/i, scheme: 'swim-for-life' },
    registrationUrl: 'https://anc.ca.apm.activecommunities.com/saanich/activity/search?onlineSiteId=0&activity_select_param=2&activity_keyword=swim%20for%20life&viewMode=list',
  },
  'oak-bay': {
    source: {
      platform: 'perfectmind',
      host: 'oakbayrec.perfectmind.com',
      org: '22950',
      // PRESCHOOL SWIM LESSONS, SCHOOL AGE SWIM LESSONS
      calendarIds: ['9287d6d2-cd6d-40c4-becd-8798d397718e', '2ed4865e-9b2b-4e1b-8b03-e5ecbbe3c32c'],
      scheme: 'oak-bay',
    },
    registrationUrl: 'https://oakbayrec.perfectmind.com/22950/Clients/BookMe4?widgetId=15f6af07-39c5-473e-b053-96653f77a406',
  },
  esquimalt: {
    source: {
      platform: 'perfectmind',
      host: 'esquimalt.perfectmind.com',
      org: '22948',
      // Lifesaving Society Swim lessons: Preschool (ages 0-5), Swimmer (ages 5-13)
      calendarIds: ['392c0799-8e64-437d-aefe-b4e75a84eb40', '0c9bdca8-b9c5-45dd-b54d-a96c37c83908'],
      scheme: 'swim-for-life',
    },
    registrationUrl: 'https://esquimalt.perfectmind.com/22948/Clients/BookMe4?widgetId=15f6af07-39c5-473e-b053-96653f77a406',
  },
  panorama: {
    source: {
      platform: 'perfectmind',
      host: 'panoramarec.perfectmind.com',
      org: '22938',
      // Early Years / Aquatics, School Age / Aquatics
      calendarIds: ['27a66cd1-ec01-4518-8b79-752fd7213d79', '63472096-8f35-438b-a33b-7f789cddc44d'],
      scheme: 'swim-for-life',
    },
    registrationUrl: 'https://panoramarec.perfectmind.com/22938/Clients/BookMe4?widgetId=15f6af07-39c5-473e-b053-96653f77a406',
  },
  seaparc: {
    source: {
      platform: 'perfectmind',
      host: 'seaparcrecreation.perfectmind.com',
      org: '22953',
      // Swim Lessons / Early Years Swim Lessons, School Age Swim Lessons
      calendarIds: ['aeaf9560-ea84-4c34-97c3-1a1d00d4b5f8', '538328e3-1e86-4c04-8e17-b96088bd4f1d'],
      scheme: 'swim-for-life',
    },
    registrationUrl: 'https://seaparcrecreation.perfectmind.com/22953/Clients/BookMe4?widgetId=15f6af07-39c5-473e-b053-96653f77a406',
  },
  'juan-de-fuca': {
    source: {
      platform: 'intelligenz',
      base: 'https://explore.wspr.ca/Westshore',
      root: 'pro_aqu_swi-les',
      venue: /Juan de Fuca/i,
      scheme: 'west-shore',
    },
    registrationUrl: 'https://explore.wspr.ca/Westshore/public/category/browse/pro_aqu_swi-les',
  },
  'westhills-y': {
    source: {
      platform: 'activenet',
      // YMCA-YWCA of Vancouver Island. Kids' classes are named "WHY Swim Lesson - Saturday 10:00am - Dolphin (6-12yrs)".
      org: 'vancouverislandy',
      location: /Westhills/i,
      names: /^WHY\b.*\bswim lesson\b/i,
      scheme: 'ymca',
    },
    registrationUrl:
      'https://anc.ca.apm.activecommunities.com/vancouverislandy/activity/search?onlineSiteId=0&activity_select_param=2&activity_keyword=WHY%20swim%20lesson&viewMode=list',
  },
};
