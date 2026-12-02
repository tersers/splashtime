import type { AvailabilityBlock, Child } from './types';

export const KID_COLORS = ['#1a73e8', '#e8710a', '#8430ce', '#0b8043', '#d01884', '#795548'];

export type ViewMode = 'week' | '3day' | 'day';

export interface AppState {
  version: 1;
  location: { lat: number; lng: number; label: string } | null;
  postalInput: string;
  selectedPoolIds: string[];
  children: Child[];
  availability: AvailabilityBlock[];
  paintParents: 1 | 2;
  termId: string | null;
  /** childId → class group key */
  selections: Record<string, string>;
  hideUnavailable: boolean;
  combosOnly: boolean;
  /** Also match classes at the same time at different pools (a parent at each). */
  crossPool: boolean;
  view: ViewMode;
  /** First visible day in day / 3-day views. */
  viewStart: number;
  remember: boolean;
  /** "No thanks" on the suggestion to paint free times. */
  narrowNudgeDismissed: boolean;
}

const STORAGE_KEY = 'splashtime:v1';

let nextId = 0;
export function newChild(index: number, used: string[] = []): Child {
  const color = KID_COLORS.find((c) => !used.includes(c)) ?? KID_COLORS[index % KID_COLORS.length];
  return {
    id: `kid-${Date.now().toString(36)}-${nextId++}`,
    name: '',
    birthYear: null,
    birthMonth: null,
    preference: null,
    level: null,
    color,
    needsSupervision: null,
  };
}

export function initialState(): AppState {
  return {
    version: 1,
    location: null,
    postalInput: '',
    selectedPoolIds: [],
    children: [newChild(0)],
    availability: [],
    paintParents: 1,
    termId: null,
    selections: {},
    hideUnavailable: false,
    combosOnly: false,
    crossPool: false,
    view: typeof window !== 'undefined' && window.innerWidth < 900 ? '3day' : 'week',
    viewStart: 0,
    remember: false,
    narrowNudgeDismissed: false,
  };
}

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Loads saved inputs, if the user previously chose "Remember on this device". */
export function loadState(): AppState {
  const fresh = initialState();
  const raw = storage()?.getItem(STORAGE_KEY);
  if (!raw) return fresh;
  try {
    const saved = JSON.parse(raw) as Partial<AppState>;
    if (saved.version !== 1) return fresh;
    const merged = { ...fresh, ...saved, remember: true };
    if (!Array.isArray(merged.children) || merged.children.length === 0) merged.children = fresh.children;
    return merged;
  } catch {
    return fresh;
  }
}

export function persistState(state: AppState): void {
  const s = storage();
  if (!s) return;
  if (state.remember) s.setItem(STORAGE_KEY, JSON.stringify(state));
  else s.removeItem(STORAGE_KEY);
}

export function forgetEverything(): AppState {
  storage()?.removeItem(STORAGE_KEY);
  return initialState();
}
