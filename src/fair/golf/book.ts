import { nudgeStickers } from '../../stickers/store';
import { HOLES, mostOf, parOf, scoreOf, sum, tenths, type CourseId } from './score';

/*
 * What the player has done at ink golf: a round under way on each course, the best round, and the least ink on every
 * hole. All ink is in tenths of a metre (score.ts). Nothing in here is changed: every move makes a new book.
 */

export interface Round {
  /** What each hole came to that is over and done with, in order. With all nine in, the round is finished. */
  scores: readonly number[];
  /** On the hole being played: how often the player has gone back. */
  fines: number;
  /** There is ink on the board. If the player leaves now, coming back is starting again. */
  begun: boolean;
}

export interface GolfBook {
  rounds: Readonly<Partial<Record<CourseId, Round>>>;
  /** The best round of each course, hole by hole. */
  best: Readonly<Partial<Record<CourseId, readonly number[]>>>;
  /** The least ink on each hole, in a round or in practice. Null until the hen has been in that nest. */
  holes: Readonly<Record<CourseId, ReadonlyArray<number | null>>>;
}

const KEY = 'chicken-scratch.golf.v1';
const COURSES: readonly CourseId[] = ['front', 'back'];
const EMPTY: Round = { scores: [], fines: 0, begun: false };
/** Nobody goes back more often than this. It is only there to keep a book that was tampered with within bounds. */
const MOST_FINES = 999;

export const isOver = (round: Round): boolean => round.scores.length >= HOLES;

// ---------------------------------------------------------------- moves

const withRound = (book: GolfBook, course: CourseId, change: Partial<Round>): GolfBook => ({
  ...book,
  rounds: { ...book.rounds, [course]: { ...(book.rounds[course] ?? EMPTY), ...change } },
});

export const teeOff = (book: GolfBook, course: CourseId): GolfBook => withRound(book, course, EMPTY);

/** The first ink of an attempt is on the board. */
export const begin = (book: GolfBook, course: CourseId): GolfBook => (book.rounds[course]?.begun ? book : withRound(book, course, { begun: true }));

/** A shape was taken back, or the hole started again. `left` is whether there is still ink on the board. */
export const goBack = (book: GolfBook, course: CourseId, left: boolean): GolfBook =>
  withRound(book, course, { fines: Math.min(MOST_FINES, (book.rounds[course]?.fines ?? 0) + 1), begun: left });

/** Back at a hole that was left with ink on the board. What was drawn is gone, so that counts as starting again. */
export const comeBack = (book: GolfBook, course: CourseId): GolfBook => (book.rounds[course]?.begun ? goBack(book, course, false) : book);

/** The hen is in the nest, with this much ink on the board. */
export function holeOut(book: GolfBook, course: CourseId, ink: number): GolfBook {
  const { scores, fines } = book.rounds[course] ?? EMPTY;
  const score = scoreOf(ink, fines, parOf(course, scores.length));
  return finish(practised(book, course, scores.length, score), course, score);
}

export function giveUp(book: GolfBook, course: CourseId): GolfBook {
  return finish(book, course, mostOf(parOf(course, book.rounds[course]?.scores.length ?? 0)));
}

function finish(book: GolfBook, course: CourseId, score: number): GolfBook {
  const scores = [...(book.rounds[course]?.scores ?? []), score];
  const next = withRound(book, course, { ...EMPTY, scores });
  const best = book.best[course];
  if (scores.length < HOLES || (best && sum(best) <= sum(scores))) return next;
  return { ...next, best: { ...book.best, [course]: scores } };
}

/** A hole played, in a round or not: keep it if it took less ink than ever before. */
export function practised(book: GolfBook, course: CourseId, hole: number, ink: number): GolfBook {
  const before = book.holes[course][hole];
  if (before !== null && before <= ink) return book;
  return { ...book, holes: { ...book.holes, [course]: book.holes[course].map((was, i) => (i === hole ? ink : was)) } };
}

// --------------------------------------------------------------- keeping

const isScore = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0 && (v as number) <= tenths(100);
const fields = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

/** Whatever is in the store may be anything. What doesn't look like golf is left out. */
export function cleanBook(data: unknown): GolfBook {
  const { rounds, best, holes } = fields(data);
  const book = { rounds: {} as Partial<Record<CourseId, Round>>, best: {} as Partial<Record<CourseId, number[]>>, holes: {} as Record<CourseId, Array<number | null>> };
  for (const course of COURSES) {
    const { scores, fines, begun } = fields(fields(rounds)[course]);
    if (Array.isArray(scores) && scores.length <= HOLES && scores.every(isScore))
      book.rounds[course] = { scores, fines: Number.isInteger(fines) ? Math.max(0, Math.min(MOST_FINES, fines as number)) : 0, begun: begun === true };
    const top = fields(best)[course];
    if (Array.isArray(top) && top.length === HOLES && top.every(isScore)) book.best[course] = top;
    const least = fields(holes)[course];
    book.holes[course] = Array.from({ length: HOLES }, (_, i) => (Array.isArray(least) && isScore(least[i]) ? least[i] : null));
  }
  return book;
}

export function loadBook(): GolfBook {
  try {
    return cleanBook(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return cleanBook(null);
  }
}

export function saveBook(book: GolfBook): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(book));
  } catch {
    /* play on without saving */
  }
  nudgeStickers();
}
