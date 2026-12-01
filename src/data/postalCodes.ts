/**
 * Approximate centres of Greater Victoria forward sortation areas (the first
 * three characters of a postal code). Used for distance sorting only, so the
 * user's postal code never leaves the browser.
 */
export const postalAreas: Record<string, { lat: number; lng: number; label: string }> = {
  V8L: { lat: 48.655, lng: -123.42, label: 'Sidney / North Saanich' },
  V8M: { lat: 48.575, lng: -123.42, label: 'Central Saanich' },
  V8N: { lat: 48.488, lng: -123.318, label: 'Gordon Head' },
  V8P: { lat: 48.466, lng: -123.338, label: 'Saanich East' },
  V8R: { lat: 48.438, lng: -123.322, label: 'Oak Bay North' },
  V8S: { lat: 48.418, lng: -123.322, label: 'Oak Bay / South Fairfield' },
  V8T: { lat: 48.441, lng: -123.352, label: 'Fernwood / Hillside' },
  V8V: { lat: 48.414, lng: -123.36, label: 'James Bay / Fairfield' },
  V8W: { lat: 48.425, lng: -123.366, label: 'Downtown Victoria' },
  V8X: { lat: 48.473, lng: -123.368, label: 'Saanich Central' },
  V8Y: { lat: 48.505, lng: -123.37, label: 'Cordova Bay' },
  V8Z: { lat: 48.46, lng: -123.395, label: 'Tillicum / Carey' },
  V9A: { lat: 48.432, lng: -123.4, label: 'Esquimalt / Vic West' },
  V9B: { lat: 48.452, lng: -123.495, label: 'Langford / View Royal' },
  V9C: { lat: 48.415, lng: -123.51, label: 'Colwood / Metchosin' },
  V9E: { lat: 48.52, lng: -123.43, label: 'Saanich West / Highlands' },
  V9Z: { lat: 48.38, lng: -123.715, label: 'Sooke' },
};
