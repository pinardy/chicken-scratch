import { nudgeStickers } from '../../stickers/store';
import { fields, isCount, isDay } from '../clean';
import { bossOf, parOf } from './draw';
import { beats, comeBack, isOver, outpaces, scoreOf, type Kind, type Run, type Score } from './run';

/** What the player has done at the boss rush: a run of each kind, under way or the last one finished, and the best there have been. */
export interface RushBook {
  runs: Readonly<Partial<Record<Kind, Run>>>;
  /** The best run of each kind. Today's bosses are others every day, so there it is the best against their time targets. */
  best: Readonly<Partial<Record<Kind, Score>>>;
  /** The best with the bosses of one day. Those of the days before are not kept. */
  today: { day: number; best: Score } | null;
}

const KEY = 'chicken-scratch.rush.v1';
const KINDS: readonly Kind[] = ['short', 'full'];
/** More than a boss ever takes, and than a run ever comes to, in tenths of a second. */
const MOST_TIME = 36_000;
const MOST_TOTAL = 100 * MOST_TIME;
const MOST_SLIPS = 9999;
const MOST_BOSSES = 999;

/** Put a run in the book. If this is what brought it to its end, its score counts. */
export function withRun(book: RushBook, kind: Kind, run: Run): RushBook {
  const before = book.runs[kind];
  if (before === run) return book;
  const next = { ...book, runs: { ...book.runs, [kind]: run } };
  if (!isOver(run) || !before || isOver(before)) return next;
  const score = scoreOf(run, parOf(run.bosses));
  const best = book.best[kind];
  if (!best || (kind === 'full' ? beats : outpaces)(score, best)) next.best = { ...book.best, [kind]: score };
  if (run.day !== null && (book.today?.day !== run.day || beats(score, book.today.best))) next.today = { day: run.day, best: score };
  return next;
}

/** Give a run up for good. One that is over stays, as the last result. */
export function without(book: RushBook, kind: Kind): RushBook {
  const { [kind]: gone, ...runs } = book.runs;
  return gone && !isOver(gone) ? { ...book, runs } : book;
}

/** Settle what was left halfway. */
export const settle = (book: RushBook): RushBook =>
  KINDS.reduce((b, kind) => {
    const run = b.runs[kind];
    return run ? withRun(b, kind, comeBack(run)) : b;
  }, book);

// --------------------------------------------------------------- keeping

/**
 * A run names its bosses. One that is no longer in the game, or no longer a boss, is taken out of the run with whatever it had on the
 * clock, and the run goes on with the rest: a long one is not to be lost over an update.
 */
function cleanRun(data: unknown): Run | undefined {
  const { day, bosses, times, slips, trying } = fields(data);
  if (!Array.isArray(bosses) || !Array.isArray(times) || !Array.isArray(slips)) return undefined;
  if (bosses.length > MOST_BOSSES || slips.length !== bosses.length || times.length > bosses.length) return undefined;
  if (!times.every((t) => isCount(t, MOST_TIME)) || !slips.every((n) => isCount(n, MOST_SLIPS))) return undefined;
  if (new Set(bosses).size !== bosses.length) return undefined;
  const kept = bosses.map((id, at) => typeof id === 'string' && bossOf(id) !== undefined && at);
  const still = <T>(list: readonly T[]) => list.filter((_, at) => kept[at] === at);
  const run: Run = { day: isDay(day) ? day : null, bosses: still(bosses), times: still(times), slips: still(slips), trying: trying === true };
  if (!run.bosses.length) return undefined;
  // The boss whose clock ran has gone, or all that were left to do.
  return kept[times.length] === times.length ? run : { ...run, trying: false };
}

function cleanScore(data: unknown): Score | undefined {
  const { bosses, time, par } = fields(data);
  return isCount(bosses, MOST_BOSSES) && bosses > 0 && isCount(time, MOST_TOTAL) && isCount(par, MOST_TOTAL) ? { bosses, time, par } : undefined;
}

/** Whatever is in the store may be anything. What doesn't look like a boss rush is left out. */
export function cleanBook(data: unknown): RushBook {
  const { runs, best, today } = fields(data);
  const book = { runs: {} as Partial<Record<Kind, Run>>, best: {} as Partial<Record<Kind, Score>>, today: null as RushBook['today'] };
  for (const kind of KINDS) {
    const run = cleanRun(fields(runs)[kind]);
    // Only the bosses of a day have a day.
    if (run && (run.day !== null) === (kind === 'short')) book.runs[kind] = run;
    const score = cleanScore(fields(best)[kind]);
    if (score) book.best[kind] = score;
  }
  const { day, best: top } = fields(today);
  const score = cleanScore(top);
  if (isDay(day) && score) book.today = { day, best: score };
  return book;
}

export function loadBook(): RushBook {
  try {
    return cleanBook(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return cleanBook(null);
  }
}

export function saveBook(book: RushBook): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(book));
    nudgeStickers();
  } catch {
    /* play on without saving */
  }
}
