import type { Pool } from '../types.ts';

/**
 * Real Greater Victoria public pools. Coordinates are approximate and stored
 * here so the app never has to look anything up at runtime. Where each pool
 * publishes its lessons lives in scripts/ingest/sources.ts.
 */
export const pools: Pool[] = [
  {
    id: 'commonwealth',
    name: 'Saanich Commonwealth Place',
    shortName: 'Commonwealth',
    address: '4636 Elk Lake Dr, Victoria, BC',
    lat: 48.4899,
    lng: -123.3826,
    website: 'https://www.saanich.ca/',
  },
  {
    id: 'gordon-head',
    name: 'Gordon Head Recreation Centre',
    shortName: 'Gordon Head',
    address: '4100 Lambrick Way, Victoria, BC',
    lat: 48.4842,
    lng: -123.3138,
    website: 'https://www.saanich.ca/',
  },
  {
    id: 'oak-bay',
    name: 'Oak Bay Recreation Centre',
    shortName: 'Oak Bay',
    address: '1975 Bee St, Victoria, BC',
    lat: 48.4361,
    lng: -123.3245,
    website: 'https://www.oakbay.ca/',
  },
  {
    id: 'esquimalt',
    name: 'Esquimalt Recreation Centre',
    shortName: 'Esquimalt',
    address: '527 Fraser St, Esquimalt, BC',
    lat: 48.4318,
    lng: -123.4138,
    website: 'https://www.esquimalt.ca/',
  },
  {
    id: 'juan-de-fuca',
    name: 'Juan de Fuca Recreation Centre',
    shortName: 'Juan de Fuca',
    address: '1767 Island Hwy, Victoria, BC',
    lat: 48.4436,
    lng: -123.4719,
    website: 'https://www.westshorerecreation.ca/',
  },
  {
    // YMCA-YWCA of Vancouver Island.
    id: 'westhills-y',
    name: 'Westhills YMCA-YWCA',
    shortName: 'Westhills Y',
    address: '1319 Westhills Dr, Langford, BC',
    lat: 48.4462,
    lng: -123.5334,
    website: 'https://vancouverislandy.com/',
    registrationNote: 'Lessons are for YMCA-YWCA members only.',
  },
  {
    id: 'panorama',
    name: 'Panorama Recreation Centre',
    shortName: 'Panorama',
    address: '1885 Forest Park Dr, North Saanich, BC',
    lat: 48.6553,
    lng: -123.4302,
    website: 'https://www.crd.bc.ca/',
  },
  {
    id: 'seaparc',
    name: 'SEAPARC Leisure Complex',
    shortName: 'SEAPARC',
    address: '2168 Phillips Rd, Sooke, BC',
    lat: 48.3828,
    lng: -123.7058,
    website: 'https://www.crd.bc.ca/',
  },
];
