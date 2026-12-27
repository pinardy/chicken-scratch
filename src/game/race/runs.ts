import { isSparing } from '../thirdStar';
import type { LevelDef } from '../types';
import type { Input } from '../undo';

/*
 * The player's best run of each level, kept so that it can be raced: it plays again alongside a new attempt, as a
 * shadow (shadow.ts). This file is all that a level needs to open: whether there is such a run, and whether the player
 * wants to race it. Packing a run, checking it and playing it are fetched when they are wanted.
 *
 * Best effort, like progress: any failure just means "nothing kept".
 */

const KEY = 'chicken-scratch.runs.v1';
const RACE_KEY = 'chicken-scratch.race.v1';

/** All the runs together are no bigger than this, in characters. A browser has room for about five million, for everything. */
export const CAP = 1_500_000;
/** Nor is one of them bigger than this, or a few long doodles would have the room of a hundred runs. */
export const RUN_CAP = 60_000;
/** A run that took longer than this (20 minutes) is not kept: checking it would take too long. */
export const LONGEST = 72_000;

/** A winning run: what the player did and when, and how it came out. */
export interface Run {
  /** How many physics steps the level's clock had run at the win. */
  steps: number;
  shapes: number;
  inputs: readonly Input[];
}

/** A run as it is saved. The names are short, as there may be hundreds. */
export interface Kept {
  /** What the level was like (see `fingerprintOf`). A run is of no use on a level that has changed. */
  f: string;
  /** Steps at the win, and shapes. */
  w: number;
  n: number;
  /** When it was kept: a number that only ever goes up. The lowest go first when room runs out. */
  o: number;
  /** What was done (see pack.ts). */
  i: unknown[];
}

/** All of them, by the id of their level: what is saved, as JSON. */
export type Book = Record<string, Kept>;

/** What is only there to be read by the player, or is worked out again from the run. A change to any of it leaves a run as good as it was. */
const WORDS = new Set(['title', 'goal', 'hint', 'intro', 'lost', 'difficulty', 'chapter', 'bonus', 'golden', 'par']);

const prints = new WeakMap<LevelDef, string>();

/** A few letters that are different for a level that plays differently. */
export function fingerprintOf(level: LevelDef): string {
  let print = prints.get(level);
  if (print === undefined) {
    const text = JSON.stringify(level, (key, value: unknown) => (WORDS.has(key) ? undefined : value));
    // FNV-1a, twice over with different starts: 64 bits is plenty to tell two versions of a level apart.
    let [a, b] = [0x811c9dc5, 0x01000193];
    for (let i = 0; i < text.length; i++) {
      a = Math.imul(a ^ text.charCodeAt(i), 0x01000193);
      b = Math.imul(b ^ text.charCodeAt(i), 0x811c9dc5) + i;
    }
    print = (a >>> 0).toString(36) + (b >>> 0).toString(36);
    prints.set(level, print);
  }
  return print;
}

/** One thing that was done, as far as it can be told without the level: a letter, then numbers and at most a line or two of text. */
const isDeed = (v: unknown): boolean =>
  Array.isArray(v) && v.length >= 3 && v.length <= 8 && typeof v[0] === 'string' && v[0].length === 1 && v.slice(1).every((x) => (typeof x === 'number' ? Number.isFinite(x) : typeof x === 'string'));

const whole = (v: unknown, least: number, most: number): v is number => Number.isInteger(v) && (v as number) >= least && (v as number) <= most;

function cleanKept(v: unknown): Kept | null {
  const k = v as Partial<Kept> | null;
  if (typeof k !== 'object' || k === null) return null;
  const { f, w, n, o, i } = k;
  if (typeof f !== 'string' || !/^[0-9a-z]{1,16}$/.test(f)) return null;
  if (!whole(w, 1, LONGEST) || !whole(n, 0, 999) || !whole(o, 0, Number.MAX_SAFE_INTEGER)) return null;
  if (!Array.isArray(i) || i.length > 4000 || !i.every(isDeed)) return null;
  const kept: Kept = { f, w, n, o, i };
  return JSON.stringify(kept).length <= RUN_CAP ? kept : null;
}

/**
 * What is saved under `chicken-scratch.runs.v1`, from anywhere at all: what is right about it, with nothing else in
 * it, or null if it is not a list of runs. Runs that make no sense are left out, and so are the oldest if there are
 * more than fit. Whether a run still wins is found out when it is wanted (keep.ts), not here.
 */
export function clean(data: unknown): Book | null {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return null;
  const all: Book = {};
  let size = 2;
  // Newest first, so that those are the ones there is room for.
  const runs = Object.entries(data)
    .map(([id, v]): [string, Kept | null] => [id, /^[a-z0-9][a-z0-9-]{0,63}$/.test(id) ? cleanKept(v) : null])
    .filter((e): e is [string, Kept] => e[1] !== null)
    .sort((a, b) => b[1].o - a[1].o);
  for (const [id, kept] of runs) {
    size += id.length + JSON.stringify(kept).length + 4;
    if (size > CAP) break;
    all[id] = kept;
  }
  return all;
}

/**
 * Which of two saved runs of one level to keep, say when a save from another device comes in: `a`, unless `b` is the
 * better one. A run of the level as it is now beats one of the level as it used to be. Without the level (it is not
 * in this game any more) there are no stars to count, and the quicker one is the better.
 */
export function betterKept(a: Kept, b: Kept, level?: LevelDef): Kept {
  if (level) {
    const print = fingerprintOf(level);
    if ((a.f === print) !== (b.f === print)) return a.f === print ? a : b;
    return beats({ steps: b.w, shapes: b.n }, { steps: a.w, shapes: a.n }, level) ? b : a;
  }
  return b.w !== a.w ? (b.w < a.w ? b : a) : b.n < a.n ? b : a;
}

let book: Book | null = null;
/** Runs that are known to play as they did: those of this visit, and kept ones that have been checked. */
const sure = new Map<string, { print: string; run: Run }>();
const listeners = new Set<() => void>();
let version = 0;

function open(): Book {
  if (book) return book;
  book = {};
  try {
    book = clean(JSON.parse(localStorage.getItem(KEY) ?? '{}')) ?? {};
  } catch {
    /* nothing kept */
  }
  return book;
}

/** Write them all, throwing out the oldest until they fit. `keep` is the one that stays whatever happens. */
function save(keep?: string): void {
  const all = open();
  const oldestFirst = () => Object.keys(all).filter((id) => id !== keep).sort((a, b) => all[a].o - all[b].o);
  let text = JSON.stringify(all);
  for (const id of oldestFirst()) {
    if (text.length <= CAP) break;
    delete all[id];
    text = JSON.stringify(all);
  }
  // The browser may have less room than that, with whatever else is saved there: then a quarter go at a time.
  for (let tries = 0; tries < 8; tries++) {
    try {
      localStorage.setItem(KEY, text);
      return;
    } catch {
      const out = oldestFirst();
      if (!out.length) return;
      for (const id of out.slice(0, Math.ceil(out.length / 4))) delete all[id];
      text = JSON.stringify(all);
    }
  }
}

function changed(): void {
  version++;
  listeners.forEach((fn) => fn());
}

/** For what shows whether there is a run: told when one is kept or dropped, or the player turns racing on or off. */
export function subscribeRuns(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Changes whenever there is something to tell. */
export const runsVersion = (): number => version;

/** The kept run of a level, if it is still of that level as it is now. */
export function keptRun(level: LevelDef): Kept | null {
  const kept = open()[level.id];
  if (!kept) return null;
  if (kept.f === fingerprintOf(level)) return kept;
  dropRun(level);
  return null;
}

/** The run to race there that needs no checking, if there is one. */
export function sureRun(level: LevelDef): Run | null {
  const known = sure.get(level.id);
  return known?.print === fingerprintOf(level) ? known.run : null;
}

/** How the best run of a level came out, or null if there is none to race. */
export function bestRun(level: LevelDef): Pick<Run, 'steps' | 'shapes'> | null {
  const sure = sureRun(level);
  if (sure) return { steps: sure.steps, shapes: sure.shapes };
  const kept = keptRun(level);
  return kept && { steps: kept.w, shapes: kept.n };
}

/** This run plays as it says, as it was made or checked a moment ago: from now on it is the one to race. */
export function trustRun(level: LevelDef, run: Run): void {
  sure.set(level.id, { print: fingerprintOf(level), run });
  changed();
}

/** Save a packed run, in place of what there was for that level. False if it is too big to keep. */
export function keepRun(level: LevelDef, run: Pick<Run, 'steps' | 'shapes'>, packed: unknown[]): boolean {
  const all = open();
  const kept: Kept = { f: fingerprintOf(level), w: run.steps, n: run.shapes, o: 1 + Math.max(0, ...Object.values(all).map((k) => k.o)), i: packed };
  if (JSON.stringify(kept).length > RUN_CAP) return false;
  all[level.id] = kept;
  save(level.id);
  return true;
}

/** Forget the kept run of a level: it no longer fits, or no longer wins. */
export function dropRun(level: LevelDef): void {
  const all = open();
  if (!all[level.id]) return;
  delete all[level.id];
  save();
  changed();
}

const STEP = 1 / 60;

/** What the level's clock shows after that many steps, added up the way the engine does. */
export function clockAt(steps: number): number {
  let time = 0;
  for (let i = 0; i < steps; i++) time += STEP;
  return time;
}

export const starsOf = ({ steps, shapes }: Pick<Run, 'steps' | 'shapes'>, level: LevelDef): number =>
  1 + (clockAt(steps) <= level.par.time ? 1 : 0) + (isSparing(level, shapes) ? 1 : 0);

/** Whether run `a` is the better one: more stars, else less time, else fewer shapes. */
export function beats(a: Pick<Run, 'steps' | 'shapes'>, b: Pick<Run, 'steps' | 'shapes'>, level: LevelDef): boolean {
  const stars = starsOf(a, level) - starsOf(b, level);
  if (stars) return stars > 0;
  return a.steps !== b.steps ? a.steps < b.steps : a.shapes < b.shapes;
}

/** What the win card says about a run that raced the best one. */
export function raceLine(now: Pick<Run, 'steps' | 'shapes'>, best: Pick<Run, 'steps' | 'shapes'>, level: LevelDef): string {
  const ahead = (best.steps - now.steps) / 60;
  // As on the rest of the card, a twentieth of a second is no difference.
  const gap = Math.abs(ahead) < 0.05 ? 'Neck and neck with your best' : `${Math.abs(ahead).toFixed(1)}\u00a0s ${ahead > 0 ? 'ahead of' : 'behind'} your best`;
  const stars = starsOf(now, level) - starsOf(best, level);
  const but = stars > 0 && now.steps >= best.steps ? ', but with more stars' : stars < 0 && now.steps < best.steps ? ', but with fewer stars' : '';
  return `${gap}${but}.${beats(now, best, level) ? ' This run is the one to beat now.' : ''}`;
}

// ------------------------------------------------------------ the switch

let wanted: boolean | null = null;

/** Whether the player wants their best run alongside, wherever there is one. Off until they say so. */
export function racing(): boolean {
  if (wanted === null) {
    try {
      wanted = localStorage.getItem(RACE_KEY) === 'on';
    } catch {
      wanted = false;
    }
  }
  return wanted;
}

export function setRacing(on: boolean): void {
  wanted = on;
  try {
    if (on) localStorage.setItem(RACE_KEY, 'on');
    else localStorage.removeItem(RACE_KEY);
  } catch {
    /* lasts for this visit only */
  }
  changed();
}

/** For the tests: as if the page had just been opened. */
export function forgetRuns(): void {
  book = null;
  wanted = null;
  sure.clear();
}

/** What is saved has been written by somebody else (a save brought in from another device): read it again. */
export function rereadRuns(): void {
  forgetRuns();
  changed();
}
