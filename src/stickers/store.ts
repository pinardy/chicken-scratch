/*
 * The sticker book as it is kept on the device: which stickers have been earned, which of them the player has yet to
 * see in the book, and the running totals that some of them go by. Free of the engine and of the list of stickers, as
 * the barn reads it. Best effort, like progress: any failure just means "nothing saved".
 *
 * A sticker once earned is never taken away, whatever becomes of the rule or the progress it was earned by.
 */

const KEY = 'chicken-scratch.stickers.v1';

/** How many stickers there are. A number here, so that the barn needn't fetch the list of them; tests/stickers.test.ts keeps it true. */
export const STICKERS_IN_ALL = 36;

/** What is counted across attempts. */
export const TALLIES = ['kernels', 'burrows', 'splashes', 'ink'] as const;
export type Tally = (typeof TALLIES)[number];
export type Tallies = Record<Tally, number>;

export interface StickerLog {
  /** The ids of the stickers that have been earned, oldest first. */
  earned: readonly string[];
  /** Those of them that have not been looked at in the book. */
  fresh: readonly string[];
  tallies: Readonly<Tallies>;
}

/** No id is longer than this, and no book has more of them. */
const LONGEST = 40;
const MOST = 200;
/** No total gets beyond this. It only keeps a book that was tampered with within bounds. */
const MOST_TALLY = 1e7;

const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= LONGEST && /^[a-z0-9-]+$/.test(v);
const ids = (v: unknown): string[] => [...new Set(Array.isArray(v) ? v.filter(isId) : [])].slice(0, MOST);

/** Whatever is in the store may be anything. What doesn't look like a sticker book is left out. */
export function cleanStickers(data: unknown): StickerLog {
  const { earned, fresh, tallies } = (data && typeof data === 'object' ? data : {}) as Partial<Record<keyof StickerLog, unknown>>;
  const had = ids(earned);
  const counted = (tallies && typeof tallies === 'object' ? tallies : {}) as Record<string, unknown>;
  const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(MOST_TALLY, v) : 0);
  return {
    earned: had,
    fresh: ids(fresh).filter((id) => had.includes(id)),
    tallies: Object.fromEntries(TALLIES.map((t) => [t, count(Object.hasOwn(counted, t) ? counted[t] : 0)])) as Tallies,
  };
}

function read(): StickerLog {
  try {
    return cleanStickers(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return cleanStickers(null);
  }
}

let log: StickerLog | null = null;
const listeners = new Set<() => void>();

/** The book as it stands. The same object until something changes, so it can be a React snapshot. */
export const stickerLog = (): StickerLog => (log ??= read());

/** Forget what is in memory and go by the device again. For tests, and for a save that was brought in from elsewhere. */
export function reloadStickers(): StickerLog {
  log = read();
  listeners.forEach((fn) => fn());
  return log;
}

/**
 * Two books put together, as when a save is brought in from another device: every sticker that either has, `a`'s first,
 * and the higher of each running total. A sticker is new only if neither has looked at it. Nothing is ever lost by it,
 * as a book only grows. Pure: both go through `cleanStickers` first.
 */
export function mergeStickers(a: unknown, b: unknown): StickerLog {
  const [one, other] = [cleanStickers(a), cleanStickers(b)];
  const earned = [...new Set([...one.earned, ...other.earned])].slice(0, MOST);
  const seen = (id: string) => [one, other].some((book) => book.earned.includes(id) && !book.fresh.includes(id));
  return {
    earned,
    fresh: earned.filter((id) => !seen(id)),
    tallies: Object.fromEntries(TALLIES.map((t) => [t, Math.max(one.tallies[t], other.tallies[t])])) as Tallies,
  };
}

/** What is on the device and what this tab knows: another tab may have added to the book meanwhile, and where nothing can be saved the book is in memory only. */
const latest = (): StickerLog => mergeStickers(read(), stickerLog());

function keep(next: StickerLog): void {
  log = next;
  try {
    // Totals are kept to the centimetre, which is finer than anything they are shown to.
    const tallies = Object.fromEntries(TALLIES.map((t) => [t, Math.round(next.tallies[t] * 100) / 100]));
    localStorage.setItem(KEY, JSON.stringify({ earned: next.earned, fresh: next.fresh, tallies }));
  } catch {
    /* play on without saving */
  }
  listeners.forEach((fn) => fn());
}

export function subscribeStickers(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Put these in the book. Returns the ones that were not in it yet. */
export function earnStickers(wanted: readonly string[]): string[] {
  if (wanted.length === 0) return [];
  const now = latest();
  const news = [...new Set(wanted)].filter((id) => isId(id) && !now.earned.includes(id));
  if (news.length === 0) return [];
  keep({ ...now, earned: [...now.earned, ...news], fresh: [...now.fresh, ...news] });
  return news;
}

/** Add to the running totals. Returns them as they are from now on. */
export function addTallies(more: Partial<Tallies>): Tallies {
  const now = latest();
  const add = TALLIES.filter((t) => Number.isFinite(more[t]) && more[t]! > 0);
  if (add.length === 0) return now.tallies;
  const tallies = { ...now.tallies };
  for (const t of add) tallies[t] = Math.min(MOST_TALLY, tallies[t] + more[t]!);
  keep({ ...now, tallies });
  return tallies;
}

/** The player has looked at these in the book. */
export function seenStickers(seen: readonly string[]): void {
  const now = latest();
  const fresh = now.fresh.filter((id) => !seen.includes(id));
  if (fresh.length !== now.fresh.length) keep({ ...now, fresh });
}

// --------------------------------------------------------------- news

/** A sticker that was just earned and has yet to be shown: on a card that has room for it, or else as a note. */
const news: string[] = [];
const readers = new Set<() => void>();

/** Stickers that nobody has shown yet. */
export const stickerNews = (): readonly string[] => news;

export function tellStickers(earned: readonly string[]): void {
  if (earned.length === 0) return;
  news.push(...earned);
  readers.forEach((fn) => fn());
}

/** Take them off the pile: whoever asks is going to show them. */
export function takeStickerNews(): string[] {
  return news.splice(0);
}

export function subscribeStickerNews(fn: () => void): () => void {
  readers.add(fn);
  return () => readers.delete(fn);
}

// ------------------------------------------------------------- nudges

/*
 * Other parts of the game say here that something a sticker goes by may have changed, without knowing any of the rules.
 * The judge (judge.ts) is fetched after the first paint, so what comes before that waits for it.
 */

type Judge = (feats: readonly string[]) => void;
let judge: Judge | null = null;
let waiting: string[] | null = null;

/** Something was saved that stickers go by, or with `feat` the player has done the thing that this sticker is for. */
export function nudgeStickers(feat?: string): void {
  if (judge) return judge(feat ? [feat] : []);
  waiting = [...new Set([...(waiting ?? []), ...(feat ? [feat] : [])])];
}

export function setStickerJudge(fn: Judge): void {
  judge = fn;
  const feats = waiting;
  waiting = null;
  if (feats) fn(feats);
}
