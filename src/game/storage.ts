import { sectionOf } from './levels';
import type { LevelDef, Result } from './types';

const KEY = 'chicken-scratch.progress.v1';
/** The game's working title was Sketchfall; progress saved under that name is still honoured. */
const LEGACY_KEY = 'sketchfall.progress.v1';

export interface Best {
  stars: number;
  time: number;
  shapes: number;
}

export type Progress = Record<string, Best>;

/** Progress lives in localStorage. Any failure (private mode, quota) just means "no saved progress". */
export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem(LEGACY_KEY);
    const data: unknown = raw ? JSON.parse(raw) : {};
    return data && typeof data === 'object' ? (data as Progress) : {};
  } catch {
    return {};
  }
}

/** What a level is called in everything that is saved. */
export const isLevelId = (id: unknown): id is string => typeof id === 'string' && /^[a-z0-9][a-z0-9:-]{0,63}$/.test(id);

/**
 * The bests in something from elsewhere (a save code), which may be anything. Levels this copy of the game doesn't
 * know are kept, as a newer one may. Null if it is no progress at all.
 */
export function cleanProgress(data: unknown): Progress | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const good: Progress = {};
  for (const [id, best] of Object.entries(data).slice(0, 5000)) {
    const { stars, time, shapes } = (best && typeof best === 'object' ? best : {}) as Partial<Record<keyof Best, unknown>>;
    const whole = (v: unknown, most: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= most;
    if (isLevelId(id) && whole(stars, 3) && whole(shapes, 9999) && typeof time === 'number' && time >= 0 && time <= 1e6) good[id] = { stars, time, shapes };
  }
  return good;
}

export function saveProgress(p: Progress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* play on without saving */
  }
}

/** Keep the best of each measure across attempts. */
export function mergeResult(p: Progress, levelId: string, r: Result): Progress {
  const prev = p[levelId];
  return {
    ...p,
    [levelId]: {
      stars: Math.max(prev?.stars ?? 0, r.stars),
      time: Math.min(prev?.time ?? Infinity, r.time),
      shapes: Math.min(prev?.shapes ?? Infinity, r.shapes),
    },
  };
}

/**
 * Every section (difficulty tier or chapter) is open from the start. Inside a section, its first
 * two levels are open, and solving a level opens the next two, so one unsolved level can always be
 * skipped. A level solved on the journey is open as well, wherever it is in its section. `levels` must be grouped by
 * section (as LEVELS is).
 */
export function isUnlocked(index: number, levels: Array<Pick<LevelDef, 'id' | 'difficulty' | 'chapter'>>, p: Progress): boolean {
  if (p[levels[index].id]) return true;
  const section = sectionOf(levels[index]);
  for (const back of [1, 2]) {
    const prev = levels[index - back];
    // Ran off the start of the section: this is one of its first two levels.
    if (!prev || sectionOf(prev) !== section) return true;
    if (p[prev.id]) return true;
  }
  return false;
}
