import { cleanSaved, mergeSaved, ownSaved } from '../editor/store';
import { MOST_SURPRISES, cleanChain, seedOf, type ChainLog } from '../fair/chain/store';
import { cleanClimb, type ClimbBest } from '../fair/climb/best';
import { TOGETHER_IDS, cleanDuo, type DuoLog } from '../fair/duo/best';
import { beats } from '../fair/gauntlet/run';
import { cleanBook as cleanGauntlet, type GauntletBook } from '../fair/gauntlet/store';
import { cleanBook as cleanGolf, type GolfBook } from '../fair/golf/book';
import { beats as beatsRush, outpaces } from '../fair/rush/run';
import { cleanBook as cleanRush, type RushBook } from '../fair/rush/store';
import { sum, type CourseId } from '../fair/golf/score';
import { cleanBoard } from '../free/store';
import { cleanLog, withWin, type DailyLog } from '../game/daily/calendar';
import { cleanBasket } from '../game/eggBasket';
import { cleanFavourites } from '../game/favourites';
import { cleanFeathers } from '../game/feathers';
import { cleanOutfit, cleanPrizes } from '../game/flock';
import { LEVELS } from '../game/levels';
import { betterKept, clean as cleanRuns, type Book as RunBook } from '../game/race/runs';
import { cleanWhereabouts } from '../game/journey';
import { cleanProgress, isLevelId, type Progress } from '../game/storage';
import { cleanStatsCarried, mergeStats } from '../stats/store';
import { cleanStickers, mergeStickers } from '../stickers/store';
import type { Result } from '../game/types';

/*
 * What a save code carries: one entry for each key in localStorage that holds something the player has earned or
 * made. Whatever is not in this list stays on the device: the settings for sound, music, vibration, less movement
 * and tilting the phone belong to the device, and a key that somebody adds later is not carried until it gets an
 * entry here.
 *
 * TO CARRY ANOTHER KEY, add an entry to CARRIED. The least it takes is
 *
 *     { key: 'chicken-scratch.thing.v1', clean: plainData, merge: fillIn },
 *
 * which takes any JSON of a sane size and, when two saves are put together, keeps what is here and adds what only
 * the code has (`allOf`, `records` and `eachBest` know a little more). Better is the owner's own check for `clean`, and a
 * `merge` that knows what is best. The order of the
 * entries is the order of writing, and nothing else. See format.ts: a key that has shipped stays for good.
 */

export interface Carried<T = any> {
  /** The key in localStorage, which is also its name in a code. */
  key: string;
  /** Where the game kept it under its working title. Read when there is nothing under `key`. */
  legacy?: string;
  /** Kept as plain text instead of JSON. */
  text?: true;
  /**
   * What is good in a value from a code, which may be anything at all, in the form the game keeps it in. Null if
   * none of it is. The module that saves under the key has this.
   */
  clean: (data: unknown) => T | null;
  /** The same for what is on this device already, where the game itself is more forgiving than `clean`. */
  mine?: (data: unknown) => T | null;
  /** What is here and what a code brings, both checked, as one: the best of both, and nothing lost. */
  merge: (here: T, code: T) => T;
  /** The most letters it may take as JSON. More than that is not carried. */
  most?: number;
  /** Big, and the game is whole without it: left out of a code that would be too long to copy. */
  heavy?: true;
  /** What to call it when it is left out, to go after "without": "your best runs". */
  what?: string;
}

const MOST = 20_000;

// ------------------------------------------------- for keys whose owner has nothing better to offer

/** Any JSON that is not nested absurdly deep, as it is. The owner's own reader has to cope with what is in it. */
export function plainData(data: unknown): unknown {
  const shallow = (v: unknown, depth: number): boolean =>
    typeof v !== 'object' || v === null || (depth < 24 && Object.values(v).every((inner) => shallow(inner, depth + 1)));
  return data !== undefined && shallow(data, 0) ? data : null;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isSimple = (v: unknown) => typeof v === 'string' || typeof v === 'number';

/**
 * What is here stays; what only the code has is added, name by name, however deep. A list is one thing: the one
 * here stays whole, as it may be a run of moves as well as a set of names.
 */
export const fillIn = (here: unknown, code: unknown): unknown => records({})(here, code);

/** For a list of names or numbers that is a set: whatever is in either. */
export const allOf = (here: unknown, code: unknown): unknown => records({ sets: [''] })(here, code);

/**
 * For records that only make sense whole, such as a run and the time it took: under each name, the one here or
 * the one in the code, whichever is better. `eachBest((a, b) => a.time < b.time)`.
 */
export const eachBest =
  (better: (a: any, b: any) => boolean) =>
  (here: unknown, code: unknown): unknown => {
    if (!isRecord(here) || !isRecord(code)) return here ?? code;
    const best = (k: string) => (!Object.hasOwn(here, k) ? code[k] : Object.hasOwn(code, k) && better(code[k], here[k]) ? code[k] : here[k]);
    return Object.fromEntries([...new Set([...Object.keys(here), ...Object.keys(code)])].map((k) => [k, best(k)]));
  };

/**
 * As `fillIn`, and with what is best for some names, wherever in the value they are: of two numbers under a name in
 * `higher` the higher one stays, under one in `lower` the lower one, and two lists under a name in `sets` are put
 * together (the value itself goes by the name ''). `records({ higher: ['score', 'streak'], lower: ['time'], sets: ['seen'] })`.
 */
export function records({ higher = [], lower = [], sets = [] }: { higher?: string[]; lower?: string[]; sets?: string[] }): (here: unknown, code: unknown) => unknown {
  const merge = (here: unknown, code: unknown, name: string): unknown => {
    if (isRecord(here) && isRecord(code)) {
      return Object.fromEntries([...new Set([...Object.keys(here), ...Object.keys(code)])].map((k) => [k, !Object.hasOwn(here, k) ? code[k] : !Object.hasOwn(code, k) ? here[k] : merge(here[k], code[k], k)]));
    }
    if (Array.isArray(here) && Array.isArray(code)) return sets.includes(name) && here.every(isSimple) && code.every(isSimple) ? [...new Set([...here, ...code])] : here;
    if (typeof here === 'number' && typeof code === 'number') return higher.includes(name) ? Math.max(here, code) : lower.includes(name) ? Math.min(here, code) : here;
    return here ?? code;
  };
  return (here, code) => merge(here, code, '');
}

// ----------------------------------------------------------------- how the game's own keys merge

const union = (here: string[], code: string[]): string[] => [...new Set([...here, ...code])];
const mine = <T>(here: T): T => here;

/** The best of each measure for every level, as a win is counted (mergeResult). What is only here is left as it is. */
function mergeProgress(here: Progress, code: Progress): Progress {
  const out = { ...here };
  for (const [id, b] of Object.entries(code)) {
    const a = cleanProgress({ [id]: here[id] })?.[id];
    out[id] = a ? { stars: Math.max(a.stars, b.stars), time: Math.min(a.time, b.time), shapes: Math.min(a.shapes, b.shapes) } : b;
  }
  return out;
}

/** Every day of both, counted as wins are: the best run, and late only if it was late both times. The streaks join up. */
function mergeDaily(here: DailyLog, code: DailyLog): DailyLog {
  const days: Record<string, DailyLog['days'][string]> = {};
  for (const day of new Set([...Object.keys(here.days), ...Object.keys(code.days)])) {
    const [a, b] = [here.days[day], code.days[day]];
    days[day] = a && b ? withWin({ days: { [day]: a }, longest: 0 }, Number(day), b as unknown as Result, b.late === true).days[day] : (a ?? b);
  }
  return withStreak({ days, longest: Math.max(here.longest, code.longest) });
}

/** The longest streak is at least the longest there is among the days. */
function withStreak(log: DailyLog): DailyLog {
  let longest = log.longest;
  let run = 0;
  let last = NaN;
  for (const day of Object.keys(log.days).map(Number).sort((a, b) => a - b)) {
    run = log.days[day].late ? 0 : day === last + 1 ? run + 1 : 1;
    if (run) last = day;
    longest = Math.max(longest, run);
  }
  return { days: log.days, longest };
}

/** The higher score on every board, with its line. */
function mergeChain(here: ChainLog, code: ChainLog): ChainLog {
  // Those here count as the newest, and are the last to be dropped.
  const best = { ...code.best };
  for (const [id, b] of Object.entries(here.best)) {
    const other = best[id];
    delete best[id];
    best[id] = other && other.score > b.score ? other : b;
  }
  const surprises = Object.keys(best).filter((id) => seedOf(id) !== null);
  for (const old of surprises.slice(0, Math.max(0, surprises.length - MOST_SURPRISES))) delete best[old];
  const last = here.last ?? code.last;
  return { best, ...(last !== undefined && { last }) };
}

const mergeClimb = (here: ClimbBest, code: ClimbBest): ClimbBest => ({ height: Math.max(here.height, code.height), corn: Math.max(here.corn, code.corn) });

type Duo = Pick<DuoLog, 'stars' | 'wins' | 'next'>;
const cleanDuoKept = (data: unknown): Duo => {
  const { stars, wins, next } = cleanDuo(data);
  return { stars, wins, next };
};
/** Matches are counted, not listed, so two counts can't be added up without counting some twice: the higher stays. */
function mergeDuo(here: Duo, code: Duo): Duo {
  const stars: Duo['stars'] = {};
  for (const id of TOGETHER_IDS) {
    const n = Math.max(here.stars[id] ?? 0, code.stars[id] ?? 0);
    if (n) stars[id] = n;
  }
  return { stars, wins: [Math.max(here.wins[0], code.wins[0]), Math.max(here.wins[1], code.wins[1])], next: Math.max(here.next, code.next) };
}

/** The better round of each course, the least ink on each hole, and a round under way here before one in the code. */
function mergeGolf(here: GolfBook, code: GolfBook): GolfBook {
  const best = { ...code.best };
  const least = (course: CourseId) =>
    here.holes[course].map((ink, i) => {
      const other = code.holes[course][i] ?? null;
      return ink === null ? other : other === null ? ink : Math.min(ink, other);
    });
  for (const course of ['front', 'back'] as const) {
    const [a, b] = [here.best[course], best[course]];
    if (a && (!b || sum(a) <= sum(b))) best[course] = a;
  }
  return { rounds: { ...code.rounds, ...here.rounds }, best, holes: { front: least('front'), back: least('back') } };
}

/** The better score ever, the better one of the later day, and a run under way here before one in the code. */
function mergeGauntlet(here: GauntletBook, code: GauntletBook): GauntletBook {
  const best = !here.best || (code.best && beats(code.best, here.best)) ? code.best : here.best;
  const [a, b] = [here.today, code.today];
  const today = !a || !b ? (a ?? b) : a.day !== b.day ? (a.day > b.day ? a : b) : beats(b.best, a.best) ? b : a;
  return { runs: { ...code.runs, ...here.runs }, best, today };
}

/** As the gauntlet: the better of each kind (a full rush by bosses and time, a short one by its pace), the better one of the later day, runs under way here first. */
function mergeRush(here: RushBook, code: RushBook): RushBook {
  const best: Partial<Record<'full' | 'short', NonNullable<RushBook['best']['full']>>> = { ...code.best, ...here.best };
  const [full, short] = [code.best.full, code.best.short];
  if (full && here.best.full && beatsRush(full, here.best.full)) best.full = full;
  if (short && here.best.short && outpaces(short, here.best.short)) best.short = short;
  const [a, b] = [here.today, code.today];
  const today = !a || !b ? (a ?? b) : a.day !== b.day ? (a.day > b.day ? a : b) : beatsRush(b.best, a.best) ? b : a;
  return { runs: { ...code.runs, ...here.runs }, best, today };
}

/** The best runs to race against: for each level the better of the two, a run of the level as it is now before one of how it used to be. */
function mergeRuns(here: RunBook, code: RunBook): RunBook {
  const all: RunBook = { ...code, ...here };
  for (const [id, run] of Object.entries(code)) {
    if (here[id]) all[id] = betterKept(here[id], run, LEVELS.find((l) => l.id === id));
  }
  return cleanRuns(all) ?? here;
}

/** For what is plain text in localStorage: the name of a level. */
const cleanId = (data: unknown): string | null => (isLevelId(data) ? data : null);

/** My levels, the newest first, for as many as fit. */
function cleanMade(data: unknown): ReturnType<typeof cleanSaved> {
  const saved = cleanSaved(data);
  if (!saved) return null;
  let room = 1_400_000;
  return { levels: saved.levels.filter((s) => (room -= s.code.length + 200) >= 0) };
}

// --------------------------------------------------------------------------------- the list

export const CARRIED: readonly Carried[] = [
  // Stars, times and shapes of every level solved. Merged: the best of each for every level.
  { key: 'chicken-scratch.progress.v1', legacy: 'sketchfall.progress.v1', clean: cleanProgress, mine: (d) => (isRecord(d) ? (d as Progress) : null), merge: mergeProgress, most: 400_000 },
  // Feathers, prizes kept and prizes looked at are lists of names. Merged: whatever is in either.
  { key: 'chicken-scratch.feathers.v1', clean: cleanFeathers, merge: union, most: 200_000 },
  // Golden eggs found. Merged: those of both.
  { key: 'chicken-scratch.eggs.v1', clean: cleanBasket, merge: union, most: 20_000 },
  // Levels with a heart. Merged: the hearts of both.
  { key: 'chicken-scratch.favourites.v1', clean: cleanFavourites, merge: union, most: 200_000 },
  { key: 'chicken-scratch.flock-kept.v1', clean: cleanPrizes, merge: union },
  { key: 'chicken-scratch.flock-seen.v1', clean: cleanPrizes, merge: union },
  // What the hen wears is a choice, not a record. Merged: the one here stays.
  { key: 'chicken-scratch.outfit.v1', clean: cleanOutfit, merge: (here, code) => ({ ...code, ...here }) },
  // Levels the player made. Merged: all of both; of one that is in both, the one changed last.
  { key: 'chicken-scratch.my-levels.v1', clean: cleanMade, mine: ownSaved, merge: mergeSaved, most: 2_000_000 },
  { key: 'chicken-scratch.daily.v1', clean: (d) => withStreak(cleanLog(d)), merge: mergeDaily, most: 100_000 },
  // Where the player is, on the journey and in the barn. Merged: where they are here.
  { key: 'chicken-scratch.journey.v1', clean: cleanWhereabouts, merge: mine },
  { key: 'chicken-scratch.last-level.v1', text: true, clean: cleanId, merge: mine },
  // The fairground's records. Merged: the better of each.
  { key: 'chicken-scratch.chain.v1', clean: cleanChain, merge: mergeChain, most: 600_000 },
  { key: 'chicken-scratch.climb.v1', clean: cleanClimb, merge: mergeClimb },
  { key: 'chicken-scratch.golf.v1', clean: cleanGolf, merge: mergeGolf },
  { key: 'chicken-scratch.duo.v1', clean: cleanDuoKept, merge: mergeDuo },
  { key: 'chicken-scratch.gauntlet.v1', clean: cleanGauntlet, merge: mergeGauntlet },
  { key: 'chicken-scratch.rush.v1', clean: cleanRush, merge: mergeRush },
  // Stickers: whatever either has earned, and the higher of each running total.
  { key: 'chicken-scratch.stickers.v1', clean: cleanStickers, merge: mergeStickers, most: 100_000 },
  // The tally board's counts. Merged: the higher of each, day by day for the days, as one may be an earlier copy of the other.
  { key: 'chicken-scratch.stats.v1', clean: cleanStatsCarried, merge: mergeStats, most: 100_000 },
  // Big, and the game is whole without them: the first to be left out of a code that is too long to copy.
  { key: 'chicken-scratch.runs.v1', clean: cleanRuns, merge: mergeRuns, most: 2_000_000, heavy: true, what: 'your best runs' },
  // The free play yard is one board. Merged: the one here stays.
  { key: 'chicken-scratch.free.v1', clean: cleanBoard, merge: mine, most: 300_000 },
];

/**
 * Saved keys that are not carried, on purpose: they are about the device, not about the player. A test goes through
 * the game for keys that are in neither list, so that a new one is not forgotten.
 */
export const STAYS: readonly string[] = [
  'chicken-scratch.sound.v1',
  'chicken-scratch.music.v1',
  'chicken-scratch.vibration.v1',
  'chicken-scratch.motion.v1',
  'chicken-scratch.tilt-phone.v1',
  // Whether the race against the best run is switched on.
  'chicken-scratch.race.v1',
  // What was here before the last load, for Undo (door.ts).
  'chicken-scratch.before-load.v1',
];

/** A value from anywhere, checked by its entry and of a size that can be carried. Null if there is nothing in it to carry. */
export function checked<T>(entry: Carried<T>, data: unknown, own = false): T | null {
  if (data === null || data === undefined) return null;
  try {
    const value = ((own && entry.mine) || entry.clean)(data) ?? null;
    // What is here already is as big as it is.
    return value === null || (!own && JSON.stringify(value).length > (entry.most ?? MOST)) ? null : value;
  } catch {
    return null;
  }
}
