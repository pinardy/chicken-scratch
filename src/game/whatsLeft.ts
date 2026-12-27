import type { Favourites } from './favourites';
import type { Feathers } from './feathers';
import { isUnlocked, type Progress } from './storage';
import type { LevelDef } from './types';

/*
 * What a player still has to do: the level to go on with, and the filters on the barn. Also remembers which level was
 * played last, because going on from there is nearly always what a returning player wants.
 */

type Listed = Pick<LevelDef, 'id' | 'difficulty' | 'chapter' | 'bonus'>;

export interface NextUp {
  /** Place in the full level list. */
  index: number;
  /** What there is to do there. "start" is a new player's first level. */
  why: 'start' | 'solve' | 'stars' | 'feather';
}

/**
 * The level worth playing next: first whatever is unsolved, then missing stars, then missing feathers, each time looking
 * onwards from the last level played and only then from the top again. A level that was left unsolved comes before those
 * after it. Null once there is nothing left to do.
 */
export function nextUp(levels: Listed[], progress: Progress, feathers: Feathers, lastId: string | null): NextUp | null {
  const played = levels.findIndex((l) => l.id === lastId);
  // Without a last level (saves from before it was kept), the furthest one solved says most about where the player was.
  const from = played >= 0 ? played : levels.findLastIndex((l) => progress[l.id]);
  if (from < 0) return levels.length ? { index: 0, why: 'start' } : null;

  const onwards = levels.map((_, i) => (from + i) % levels.length);
  const unsolved = onwards.find((i) => !progress[levels[i].id] && isUnlocked(i, levels, progress));
  if (unsolved !== undefined) return { index: unsolved, why: 'solve' };

  // These have all been solved, so move on from the last one before offering it again.
  onwards.push(onwards.shift()!);
  for (const why of ['stars', 'feather'] as const) {
    const index = onwards.find((i) => matches(why === 'stars' ? 'stars' : 'feathers', levels[i], progress, feathers));
    if (index !== undefined) return { index, why };
  }
  return null;
}

export type Filter = 'all' | 'unsolved' | 'stars' | 'feathers' | 'favourites';

export const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'All levels' },
  { id: 'unsolved', label: 'Not solved' },
  { id: 'stars', label: 'Missing stars' },
  { id: 'feathers', label: 'Missing feathers' },
  { id: 'favourites', label: 'Favourites' },
];

/** Stars and feathers are only "missing" from solved levels. The rest are under "Not solved", and their challenge is a secret. */
export function matches(filter: Filter, level: Pick<LevelDef, 'id' | 'bonus'>, progress: Progress, feathers: Feathers, favourites: Favourites = new Set()): boolean {
  const best = progress[level.id];
  if (filter === 'all') return true;
  if (filter === 'favourites') return favourites.has(level.id);
  if (filter === 'unsolved') return !best;
  if (!best) return false;
  return filter === 'stars' ? best.stars < 3 : !!level.bonus && !feathers.has(level.id);
}

/** Where to put a player who comes back from a level the filter now hides: the next stall that is left, else the one before. */
export function nearestTo(index: number, shown: number[]): number | undefined {
  return shown.find((i) => i >= index) ?? shown.at(-1);
}

const KEY = 'chicken-scratch.last-level.v1';
/** For when there is no saving: good until the page closes. */
let lastLevel: string | null = null;

export function rememberLevel(id: string): void {
  lastLevel = id;
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* remembered for this visit only */
  }
}

/** The id of the last level played. It may be anything, so look it up before trusting it. */
export function loadLastLevel(): string | null {
  if (lastLevel) return lastLevel;
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}
