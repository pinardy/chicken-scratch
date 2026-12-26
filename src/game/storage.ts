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
