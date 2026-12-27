import { countEggs, loadBasket } from './eggBasket';
import { countFeathers, loadFeathers } from './feathers';
import { LEVELS } from './levels';
import { loadProgress, type Progress } from './storage';
import type { LevelDef } from './types';

/**
 * The hen collection: breeds and hats, unlocked by the total number of stars earned.
 *
 * This module knows what exists, what it costs and what is being worn. How it all looks is in
 * render/hen.ts. Nothing here touches the physics: an outfit is only paint.
 */

export type BreedId = 'leghorn' | 'rhode' | 'barred' | 'silkie' | 'marans' | 'easter' | 'golden';
export type HatId = 'bare' | 'straw' | 'daisy' | 'bandana' | 'party' | 'chef' | 'wizard' | 'crown' | 'feathered' | 'nest';

export interface Outfit {
  breed: BreedId;
  hat: HatId;
}

interface Prize {
  name: string;
  /** Total stars that unlock it. 'all' is every star there is, however many levels the game has. */
  stars: number | 'all';
  /** Some are earned with this many feathers instead; then `stars` is Infinity. */
  feathers?: number;
  /** The same with golden eggs. */
  eggs?: number;
}
export interface Breed extends Prize {
  kind: 'breed';
  id: BreedId;
}
export interface Hat extends Prize {
  kind: 'hat';
  id: HatId;
}
export type Item = Breed | Hat;

/*
 * The first prize comes within a level or two, then they alternate between breeds and hats with
 * slowly widening gaps. Solving every level for one star opens less than half of them; the rest
 * are for going back to earn the other two.
 */
export const BREEDS: Breed[] = [
  { kind: 'breed', id: 'leghorn', name: 'Leghorn', stars: 0 },
  { kind: 'breed', id: 'rhode', name: 'Rhode Island Red', stars: 9 },
  { kind: 'breed', id: 'barred', name: 'Barred Rock', stars: 28 },
  { kind: 'breed', id: 'silkie', name: 'Silkie', stars: 64 },
  { kind: 'breed', id: 'marans', name: 'Black Copper Marans', stars: 92 },
  { kind: 'breed', id: 'easter', name: 'Easter Egger', stars: Infinity, eggs: 30 },
  { kind: 'breed', id: 'golden', name: 'Golden Hen', stars: 'all' },
];

export const HATS: Hat[] = [
  { kind: 'hat', id: 'bare', name: 'No hat', stars: 0 },
  { kind: 'hat', id: 'straw', name: 'Straw hat', stars: 3 },
  { kind: 'hat', id: 'daisy', name: 'Daisy', stars: 18 },
  { kind: 'hat', id: 'bandana', name: 'Bandana', stars: 40 },
  { kind: 'hat', id: 'party', name: 'Party hat', stars: 52 },
  { kind: 'hat', id: 'chef', name: 'Chef\u2019s hat', stars: 78 },
  { kind: 'hat', id: 'wizard', name: 'Wizard hat', stars: 108 },
  { kind: 'hat', id: 'crown', name: 'Crown', stars: 126 },
  { kind: 'hat', id: 'feathered', name: 'Feather cap', stars: Infinity, feathers: 12 },
  { kind: 'hat', id: 'nest', name: 'Nest', stars: Infinity, eggs: 8 },
];

export const ITEMS: Item[] = [...BREEDS, ...HATS];

export const PLAIN: Outfit = { breed: 'leghorn', hat: 'bare' };

type Levels = Array<Pick<LevelDef, 'id'>>;

/** Best stars added up over the levels that exist. Saved results for unknown levels don't count. */
export function totalStars(p: Progress, levels: Levels = LEVELS): number {
  return levels.reduce((n, l) => n + Math.max(0, Math.min(3, Math.floor(Number(p[l.id]?.stars) || 0))), 0);
}

export function starsNeeded(item: Prize, levels: Levels = LEVELS): number {
  return item.stars === 'all' ? levels.length * 3 : item.stars;
}

export function isEarned(item: Item, stars: number, levels: Levels = LEVELS): boolean {
  return kept.has(item.id) || stars >= starsNeeded(item, levels);
}

/** The cheapest thing still locked, and how many more stars it takes. Null once stars have nothing left to unlock. */
export function nextPrize(stars: number, levels: Levels = LEVELS): { item: Item; toGo: number } | null {
  let next: Item | null = null;
  for (const item of ITEMS) {
    if (item.stars === Infinity || isEarned(item, stars, levels)) continue;
    if (!next || starsNeeded(item, levels) < starsNeeded(next, levels)) next = item;
  }
  return next && { item: next, toGo: starsNeeded(next, levels) - stars };
}

export interface Reward {
  /** What the new stars unlocked, cheapest first. */
  unlocked: Item[];
  next: ReturnType<typeof nextPrize>;
}

/** What a solve earned, from the progress on either side of it. Null if it added no stars. */
export function rewardFor(before: Progress, after: Progress, levels: Levels = LEVELS): Reward | null {
  const had = totalStars(before, levels);
  const has = totalStars(after, levels);
  if (has <= had) return null;
  return {
    unlocked: ITEMS.filter((i) => isEarned(i, has, levels) && !isEarned(i, had, levels)).sort(
      (a, b) => starsNeeded(a, levels) - starsNeeded(b, levels),
    ),
    next: nextPrize(has, levels),
  };
}

/** An item's name inside a sentence: breeds are proper names, hats are not. */
export function nameInText(item: Item): string {
  return item.kind === 'hat' ? item.name.toLowerCase() : item.name;
}

/** Turn whatever was saved into something the hen may wear. Each half falls back on its own. */
export function validOutfit(saved: unknown, stars: number, levels: Levels = LEVELS): Outfit {
  const { breed, hat } = (saved && typeof saved === 'object' ? saved : {}) as Record<string, unknown>;
  const pick = <T extends Item>(from: T[], id: unknown) => from.find((i) => i.id === id && isEarned(i, stars, levels));
  return {
    breed: pick(BREEDS, breed)?.id ?? PLAIN.breed,
    hat: pick(HATS, hat)?.id ?? PLAIN.hat,
  };
}

// ---- what is being worn, and which unlocks have been looked at. Saved best-effort, like progress.

const OUTFIT_KEY = 'chicken-scratch.outfit.v1';
const SEEN_KEY = 'chicken-scratch.flock-seen.v1';
const KEPT_KEY = 'chicken-scratch.flock-kept.v1';

function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* lasts for this visit only */
  }
}

/** A list of prizes (kept, or seen) from something that may be anything, such as a save code. Null if it is no list. */
export const cleanPrizes = (data: unknown): string[] | null =>
  Array.isArray(data) ? [...new Set(data.slice(0, 500).filter((id): id is string => typeof id === 'string' && /^[a-z][a-z-]{0,23}$/.test(id)))] : null;

/** An outfit from the same. Whether it has been earned is looked at when it is put on (validOutfit). Null if it is none. */
export function cleanOutfit(data: unknown): Partial<Outfit> | null {
  const { breed, hat } = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  const b = BREEDS.find((i) => i.id === breed)?.id;
  const h = HATS.find((i) => i.id === hat)?.id;
  return b || h ? { ...(b && { breed: b }), ...(h && { hat: h }) } : null;
}

/** The chapters there were before the game began to remember what had been earned. Their bosses came later. */
const FIRST_CHAPTERS: unknown[] = [undefined, 'inks', 'yard', 'pins'];

/**
 * What stays unlocked whatever it costs by now: new levels put up the price of the Golden Hen, and nobody
 * should lose her to an update. With nothing saved yet, the player may have earned her when the game had 48
 * levels, so that is worked out from their stars.
 */
function keptFrom(saved: unknown, p: Progress): Set<unknown> {
  if (Array.isArray(saved)) return new Set(saved);
  const then = LEVELS.filter((l) => FIRST_CHAPTERS.includes(l.chapter) && !l.boss);
  const had = totalStars(p, then);
  return new Set(ITEMS.filter((i) => i.stars !== 0 && had >= starsNeeded(i, then)).map((i) => i.id));
}

/** Remember everything these stars unlock. Call when the total goes up, once the reward is worked out. */
export function keepEarned(stars: number, levels: Levels = LEVELS): void {
  kept = new Set([...kept, ...ITEMS.filter((i) => i.stars !== 0 && isEarned(i, stars, levels)).map((i) => i.id)]);
  write(KEPT_KEY, [...kept]);
}

/** Unlock what this many feathers earn, for good. Returns whatever is new. */
export const keepFeathered = (feathers: number): Item[] => keepBought((i) => i.feathers !== undefined && feathers >= i.feathers);

/** The same for golden eggs. */
export const keepEgged = (eggs: number): Item[] => keepBought((i) => i.eggs !== undefined && eggs >= i.eggs);

function keepBought(pays: (item: Item) => boolean): Item[] {
  const earned = ITEMS.filter((i) => pays(i) && !kept.has(i.id));
  if (earned.length) {
    kept = new Set([...kept, ...earned.map((i) => i.id)]);
    write(KEPT_KEY, [...kept]);
  }
  return earned;
}

// The first visit saves a list even if it is empty, so that only older players get the benefit of the doubt.
let kept = keptFrom(read(KEPT_KEY), loadProgress());
keepEarned(totalStars(loadProgress()));
keepFeathered(countFeathers(loadFeathers()));
keepEgged(countEggs(loadBasket()));

const listeners = new Set<() => void>();
let outfit = validOutfit(read(OUTFIT_KEY), totalStars(loadProgress()));

/** Read by the painters on every frame, so it is a plain variable. A new object means a new outfit. */
export const currentOutfit = (): Outfit => outfit;

/** Put one item on, keeping the rest of the outfit. Callers only offer what has been unlocked. */
export function wear(item: Item): void {
  outfit = item.kind === 'breed' ? { ...outfit, breed: item.id } : { ...outfit, hat: item.id };
  write(OUTFIT_KEY, outfit);
  listeners.forEach((fn) => fn());
}

export function isWorn(item: Item, by: Outfit): boolean {
  return by[item.kind] === item.id;
}

export function subscribeOutfit(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

let seen = new Set<unknown>([read(SEEN_KEY)].flat());

/** Unlocked prizes the player hasn't been shown in the henhouse yet. */
export function unseenItems(stars: number, levels: Levels = LEVELS): Item[] {
  return ITEMS.filter((i) => i.stars !== 0 && isEarned(i, stars, levels) && !seen.has(i.id));
}

export function markSeen(items: Item[]): void {
  if (items.length === 0) return;
  seen = new Set([...seen, ...items.map((i) => i.id)]);
  write(SEEN_KEY, [...seen].filter((id) => typeof id === 'string'));
}
