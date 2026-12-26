import { LEVELS } from '../../game/levels';
import { nudgeStickers } from '../../stickers/store';
import { LIVES, STAGES, beats, comeBack, endOf, scoreOf, type Kind, type Run, type Score } from './run';

/** What the player has done at the gauntlet: a run of each kind, under way or the last one finished, and the best there has been. */
export interface GauntletBook {
  runs: Readonly<Partial<Record<Kind, Run>>>;
  best: Score | null;
  /** The best with the five of one day. Those of the days before are not kept. */
  today: { day: number; best: Score } | null;
}

const KEY = 'chicken-scratch.gauntlet.v1';
const KINDS: readonly Kind[] = ['daily', 'random'];
/** More ink than any pot holds, in tenths of a metre. */
const MOST_INK = 10_000;

/** Put a run in the book. If this is what brought it to its end, its score counts. */
export function withRun(book: GauntletBook, kind: Kind, run: Run): GauntletBook {
  const before = book.runs[kind];
  if (before === run) return book;
  const next = { ...book, runs: { ...book.runs, [kind]: run } };
  if (!endOf(run) || !before || endOf(before)) return next;
  const score = scoreOf(run);
  if (!book.best || beats(score, book.best)) next.best = score;
  if (run.day !== null && (book.today?.day !== run.day || beats(score, book.today.best))) next.today = { day: run.day, best: score };
  return next;
}

/** Settle what was left halfway. */
export const settle = (book: GauntletBook): GauntletBook =>
  KINDS.reduce((b, kind) => {
    const run = b.runs[kind];
    return run ? withRun(b, kind, comeBack(run)) : b;
  }, book);

// --------------------------------------------------------------- keeping

const isCount = (v: unknown, max: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max;
const isDay = (v: unknown): v is number => Number.isInteger(v) && Math.abs(v as number) < 1e6;
const fields = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

/** A run names its levels. If one of them is no longer in the game, there is no going on with it. */
function cleanRun(data: unknown): Run | undefined {
  const { day, levels, pot, lives, passed, used, trying } = fields(data);
  if (!Array.isArray(levels) || levels.length !== STAGES || !levels.every((id) => LEVELS.some((l) => l.id === id))) return undefined;
  if (!isCount(pot, MOST_INK) || pot === 0 || !isCount(lives, LIVES) || !isCount(passed, STAGES)) return undefined;
  if (!Array.isArray(used) || used.length !== STAGES || !used.every((ink) => isCount(ink, MOST_INK))) return undefined;
  return { day: isDay(day) ? day : null, levels, pot, lives, passed, used, trying: isCount(trying, MOST_INK) ? trying : null };
}

function cleanScore(data: unknown): Score | null {
  const { passed, ink, lives } = fields(data);
  return isCount(passed, STAGES) && isCount(ink, 100) && isCount(lives, LIVES) ? { passed, ink, lives } : null;
}

/** Whatever is in the store may be anything. What doesn't look like a gauntlet is left out. */
export function cleanBook(data: unknown): GauntletBook {
  const { runs, best, today } = fields(data);
  const book = { runs: {} as Partial<Record<Kind, Run>>, best: cleanScore(best), today: null as GauntletBook['today'] };
  for (const kind of KINDS) {
    const run = cleanRun(fields(runs)[kind]);
    // Only today's five have a day.
    if (run && (run.day !== null) === (kind === 'daily')) book.runs[kind] = run;
  }
  const { day, best: top } = fields(today);
  const score = cleanScore(top);
  if (isDay(day) && score) book.today = { day, best: score };
  return book;
}

export function loadBook(): GauntletBook {
  try {
    return cleanBook(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return cleanBook(null);
  }
}

export function saveBook(book: GauntletBook): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(book));
  } catch {
    /* play on without saving */
  }
  nudgeStickers();
}
