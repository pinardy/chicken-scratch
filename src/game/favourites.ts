import { isLevelId } from './storage';

/*
 * The levels a player has given a heart. A choice and not a record, so it is kept apart from the stars. Best effort,
 * like progress: without saving, the hearts last until the page closes.
 */

const KEY = 'chicken-scratch.favourites.v1';

/** The ids of the levels, in the order they were given their hearts. */
export type Favourites = ReadonlySet<string>;

let current: Favourites | null = null;
const listeners = new Set<() => void>();

/** The same from something that may be anything (what is saved, or a save code): ids only, each once. Null if it is no list. */
export const cleanFavourites = (data: unknown): string[] | null => (Array.isArray(data) ? [...new Set(data.slice(0, 5000).filter(isLevelId))] : null);

function read(): Favourites | null {
  try {
    const kept = cleanFavourites(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
    return kept && new Set(kept);
  } catch {
    return null;
  }
}

export const currentFavourites = (): Favourites => (current ??= read() ?? new Set());

/** Give a level a heart, or take it back. Returns whether it has one now. */
export function toggleFavourite(id: string): boolean {
  const on = !currentFavourites().has(id);
  // What is saved comes first: another tab may have added to it.
  const next = new Set(read() ?? currentFavourites());
  if (on) next.add(id);
  else next.delete(id);
  current = next;
  try {
    localStorage.setItem(KEY, JSON.stringify([...next]));
  } catch {
    /* kept for this visit only */
  }
  listeners.forEach((fn) => fn());
  return on;
}

export function subscribeFavourites(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
