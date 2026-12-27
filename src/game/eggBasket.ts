import { GOLDEN_EGGS } from './goldenEggs';
import { LEVELS } from './levels';
import { isLevelId } from './storage';
import type { LevelDef } from './types';

/* The golden eggs the player has found, kept the way feathers are: a list of level ids. Best effort, like progress. */

const KEY = 'chicken-scratch.eggs.v1';

/** The ids of the levels whose egg has been found. */
export type Basket = ReadonlySet<string>;

export function loadBasket(): Basket {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return new Set(cleanBasket(data) ?? []);
  } catch {
    return new Set();
  }
}

/** From something that may be anything (a save code, say): ids only, each once. Null if it is no list. */
export const cleanBasket = (data: unknown): string[] | null => (Array.isArray(data) ? [...new Set(data.slice(0, 5000).filter(isLevelId))] : null);

export function saveBasket(b: Basket): void {
  try {
    localStorage.setItem(KEY, JSON.stringify([...b]));
  } catch {
    /* play on without saving */
  }
}

/** The levels that have an egg. */
export const eggLevels = (levels: readonly LevelDef[] = LEVELS): LevelDef[] => levels.filter((l) => GOLDEN_EGGS[l.id]);

/** Counted over the eggs there are now, so that one that has been moved to another level doesn't count twice. */
export const countEggs = (b: Basket, levels: readonly LevelDef[] = LEVELS): number => eggLevels(levels).filter((l) => b.has(l.id)).length;
