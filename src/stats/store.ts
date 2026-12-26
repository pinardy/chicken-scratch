import { dayOf } from '../game/daily/calendar';
import { isLevelId } from '../game/storage';

/*
 * What the tally board counts and nothing else in the game keeps: how long and how often the player has been at it.
 * Whatever progress, the daily puzzle or the sticker book know already is not in here (see figures.ts). It stays on the
 * device. Best effort, like progress: any failure just means "nothing saved".
 */

const KEY = 'chicken-scratch.stats.v1';

/** What can put an end to a try. */
export const CAUSES = ['fox', 'egg', 'storm', 'fire', 'water', 'pig', 'dog', 'other'] as const;
export type Cause = (typeof CAUSES)[number];

export interface Stats {
  /** The day on which counting began, as the daily puzzle counts days. Null as long as there is nothing. */
  since: number | null;
  /**
   * Running totals, by name: time (in seconds), tries, wins, undos and shapes, `ink.<ink>` for shapes drawn where there
   * was a choice of inks, and `end.<cause>` for how lost tries ended. Names this copy of the game doesn't know are kept.
   */
  counts: Readonly<Record<string, number>>;
  /** How often each level has been tried that has yet to be won. */
  open: Readonly<Record<string, number>>;
  /** The level that took the most tries until it was won for the first time, that one included. */
  toughest: { id: string; tries: number } | null;
  /** Seconds played and levels won on each of the latest days. */
  days: Readonly<Record<string, readonly [seconds: number, wins: number]>>;
}

/** What there is to add. */
export interface More {
  counts: Readonly<Record<string, number>>;
  /** A level that had never been won before: how many tries this adds, and whether it is won now. */
  level?: { id: string; tries: number; won: boolean };
}

/** Days played that are kept. The board shows two weeks. */
const KEEP = 30;
/** These only keep a store that was tampered with within bounds. */
const MOST = 1e9;
const MOST_NAMES = 80;
const MOST_OPEN = 1000;
const DAY = 86_400;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const whole = (v: unknown, most = MOST): number => (typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.min(most, Math.floor(v)) : 0);
const isDay = (v: unknown): v is number => Number.isInteger(v) && Math.abs(v as number) < 1e6;

/** Only the latest days. */
const latest = (days: Array<[string, readonly [number, number]]>): Stats['days'] => Object.fromEntries(days.sort(([a], [b]) => Number(b) - Number(a)).slice(0, KEEP));

/** Whatever is in the store may be anything. What doesn't look like a count is left out. */
export function cleanStats(data: unknown): Stats {
  const { since, counts, open, toughest, days } = (isRecord(data) ? data : {}) as Partial<Record<keyof Stats, unknown>>;
  const good = (from: unknown, isName: (k: string) => boolean, most: number): Record<string, number> =>
    Object.fromEntries(
      Object.entries(isRecord(from) ? from : {})
        .filter(([k, v]) => isName(k) && whole(v))
        .slice(0, most)
        .map(([k, v]) => [k, whole(v)]),
    );
  const [id, tries] = isRecord(toughest) ? [toughest.id, whole(toughest.tries)] : [null, 0];
  const kept = Object.entries(isRecord(days) ? days : {}).flatMap(([day, v]): Array<[string, [number, number]]> => {
    if (!/^-?\d{1,6}$/.test(day) || !Array.isArray(v)) return [];
    const [seconds, wins] = [whole(v[0], DAY), whole(v[1], 1e5)];
    return seconds || wins ? [[String(Number(day)), [seconds, wins]]] : [];
  });
  const stats = {
    counts: good(counts, (k) => /^[a-z]{1,20}(\.[a-z]{1,20})?$/.test(k), MOST_NAMES),
    open: good(open, isLevelId, MOST_OPEN),
    toughest: isLevelId(id) && tries ? { id, tries } : null,
    days: latest(kept),
  };
  // Counts without a day they began on are still good. What can be told is that it was no later than the first day there is.
  const first = Math.min(...Object.keys(stats.days).map(Number));
  return { since: isDay(since) ? since : Number.isFinite(first) ? first : null, ...stats };
}

const isBlank = (s: Stats): boolean => s.since === null && Object.keys(s.counts).length === 0;

/** For a save code: the same, or null if there is nothing in it. */
export function cleanStatsCarried(data: unknown): Stats | null {
  const stats = cleanStats(data);
  return isBlank(stats) ? null : stats;
}

const both = <T>(a: Readonly<Record<string, T>>, b: Readonly<Record<string, T>>, join: (x: T | undefined, y: T | undefined) => T): Record<string, T> =>
  Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, join(a[k], b[k])]));
const higher = (x = 0, y = 0) => Math.max(x, y);

/**
 * Two boards put together, as when a save is brought in from another device. One may well be an earlier copy of the
 * other, so nothing is ever added up: the higher of each count stays, day by day for the days. All together the days are
 * known to have been played, so the totals are at least that. Putting the same one in twice changes nothing.
 */
export function mergeStats(a: Stats, b: Stats): Stats {
  const days = latest(Object.entries(both<readonly [number, number]>(a.days, b.days, (x, y) => [higher(x?.[0], y?.[0]), higher(x?.[1], y?.[1])])));
  const counts = both(a.counts, b.counts, higher);
  for (const [name, at] of [['time', 0], ['wins', 1]] as const) {
    const sum = Object.values(days).reduce((n, day) => n + day[at], 0);
    if (sum > (counts[name] ?? 0)) counts[name] = sum;
  }
  // Each win was a try.
  if ((counts.wins ?? 0) > (counts.tries ?? 0)) counts.tries = counts.wins;
  return {
    since: a.since === null || b.since === null ? (a.since ?? b.since) : Math.min(a.since, b.since),
    counts,
    open: both(a.open, b.open, higher),
    toughest: !a.toughest || (b.toughest && b.toughest.tries > a.toughest.tries) ? b.toughest : a.toughest,
    days,
  };
}

/** The board with more on it, on that day. */
export function withMore(s: Stats, { counts, level }: More, day: number): Stats {
  const [seconds, wins] = s.days[day] ?? [0, 0];
  const today: readonly [number, number] = [Math.min(DAY, seconds + (counts.time ?? 0)), wins + (counts.wins ?? 0)];
  const all: Record<string, readonly [number, number]> = { ...s.days };
  if (today[0] || today[1]) all[day] = today;
  // Days to come can only be from when the clock was wrong, and would push out real ones. Tomorrow is another time zone.
  const days = Object.entries(all).filter(([d]) => Number(d) <= day + 1);
  const open = { ...s.open };
  let { toughest } = s;
  if (level) {
    const tries = (open[level.id] ?? 0) + level.tries;
    if (!level.won) {
      if (tries && (open[level.id] || Object.keys(open).length < MOST_OPEN)) open[level.id] = tries;
    } else {
      delete open[level.id];
      if (tries > (toughest?.tries ?? 0)) toughest = { id: level.id, tries };
    }
  }
  return { since: s.since ?? day, counts: both(s.counts, counts, (x = 0, y = 0) => Math.min(MOST, x + y)), open, toughest, days: latest(days) };
}

// ------------------------------------------------------------------ on the device

/** Where nothing can be saved, the board lasts as long as the page does. */
let unsaved: Stats | null = null;

/** What the device has, which another tab may have added to. */
export function loadStats(): Stats {
  if (unsaved) return unsaved;
  try {
    return cleanStats(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return cleanStats(null);
  }
}

function keep(next: Stats): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    unsaved = null;
  } catch {
    unsaved = next;
  }
}

const now = () => dayOf(new Date());

export const addStats = (more: More, day = now()): void => keep(withMore(loadStats(), more, day));

/** Start counting again. What the rest of the game has saved is not touched. */
export function clearStats(day = now()): Stats {
  keep({ ...cleanStats(null), since: day });
  return loadStats();
}
