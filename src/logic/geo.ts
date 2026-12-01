import { postalAreas } from '../data/postalCodes';

export interface LatLng {
  lat: number;
  lng: number;
}

export function distanceKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export type PostalLookup =
  | { ok: true; fsa: string; lat: number; lng: number; label: string }
  | { ok: false; message: string };

/** Matches a postal code (full or first three characters) to an embedded area centre. */
export function lookupPostalCode(input: string): PostalLookup {
  const cleaned = input.trim().toUpperCase().replace(/\s+/g, '');
  if (cleaned.length === 0) return { ok: false, message: 'Enter a postal code, like V8R or V8R 1A1.' };
  const fsa = cleaned.slice(0, 3);
  if (!/^[A-Z]\d[A-Z]$/.test(fsa) || (cleaned.length > 3 && !/^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(cleaned))) {
    return { ok: false, message: "That doesn't look like a Canadian postal code. Try something like V8R 1A1." };
  }
  const area = postalAreas[fsa];
  if (!area) {
    return {
      ok: false,
      message: `${fsa} isn't in Greater Victoria, so we can't sort pools by distance. You can still pick pools from the list.`,
    };
  }
  return { ok: true, fsa, ...area };
}
