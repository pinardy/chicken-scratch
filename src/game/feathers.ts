import { LEVELS } from './levels';
import type { LevelDef } from './types';

/*
 * A level's extra challenge earns its feather. Feathers are kept apart from progress, so the saved stars look
 * the way they always have. Best effort, like progress: any failure just means "nothing saved".
 */

const KEY = 'chicken-scratch.feathers.v1';

/** The ids of the levels whose challenge has been met. */
export type Feathers = ReadonlySet<string>;

export function loadFeathers(): Feathers {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return new Set(Array.isArray(data) ? data.filter((id) => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}

export function saveFeathers(f: Feathers): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([...f]));
  } catch {
    /* play on without saving */
  }
}

/** Counted over the levels that have one now, so a level that is dropped can't push the count past the total. */
export function countFeathers(f: Feathers, levels: LevelDef[] = LEVELS): number {
  return levels.filter((l) => l.bonus && f.has(l.id)).length;
}
