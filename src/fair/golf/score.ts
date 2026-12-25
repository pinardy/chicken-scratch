/**
 * How ink golf is counted. Kept free of the engine and of the courses, as the fairground loads it.
 *
 * The rules, as the player meets them:
 *  - What counts is the ink on the board when the hen is in the nest, in as many shapes as it takes.
 *  - Taking a shape back and starting the hole again cost half a metre each. The ink itself comes back.
 *  - A hole never costs more than twice its par, and can be given up for that.
 * Half a metre is a stroke, so the golf words go by it too.
 *
 * Ink is kept in tenths of a metre, in whole numbers, so that a card adds up to what it says.
 */

export type CourseId = 'front' | 'back';
export const HOLES = 9;

export const COURSE_NAMES: Record<CourseId, string> = { front: 'The front paddock', back: 'The back forty' };

/** In metres, hole by hole. */
const PARS: Record<CourseId, readonly number[]> = {
  front: [2, 3, 3, 1.5, 2, 2, 2.5, 2, 2],
  back: [3, 2.5, 3, 3, 2.5, 2, 2, 3, 2.5],
};

/** What going back costs. */
export const FINE = 5;

export const tenths = (metres: number): number => Math.round(metres * 10);
/** "2.4 m", which stays on one line. */
export const inkText = (score: number): string => `${(score / 10).toFixed(1)}\u00a0m`;

/** What going back costs, in words. */
export const COST = inkText(FINE);

export const parOf = (course: CourseId, hole: number): number => tenths(PARS[course][hole]);
/** Of the first so many holes, or the whole course. */
export const parTo = (course: CourseId, holes = HOLES): number => PARS[course].slice(0, holes).reduce((sum, par) => sum + tenths(par), 0);
/** The most a hole can cost. */
export const mostOf = (par: number): number => 2 * par;

/** What a hole comes to: the ink, and half a metre for every time the player went back. */
export const scoreOf = (ink: number, fines: number, par: number): number => Math.min(mostOf(par), ink + fines * FINE);

export type Term = 'ace' | 'eagle' | 'birdie' | 'par' | 'bogey' | 'double';

/** As little as a dot costs, which is as little as there is. */
const ACE = 3;

export function termOf(score: number, par: number): Term {
  const strokes = (score - par) / FINE;
  if (score <= ACE) return 'ace';
  if (strokes <= -2) return 'eagle';
  if (strokes <= -1) return 'birdie';
  if (strokes <= 0) return 'par';
  return strokes <= 1 ? 'bogey' : 'double';
}

/** The words, best first, and what they stand for. */
export const TERMS: Record<Term, { name: string; means: string }> = {
  ace: { name: 'Hole in one', means: 'with a single dot' },
  eagle: { name: 'Eagle', means: '1 m or more under par' },
  birdie: { name: 'Birdie', means: 'half a metre or more under par' },
  par: { name: 'Par', means: 'on par, or a little under' },
  bogey: { name: 'Bogey', means: 'up to half a metre over par' },
  double: { name: 'Double bogey', means: 'more than that over par' },
};

/** "0.9 m under par" */
export function against(score: number, par: number): string {
  if (score === par) return 'on par';
  return `${inkText(Math.abs(score - par))} ${score < par ? 'under' : 'over'} par`;
}

export const sum = (scores: readonly number[]): number => scores.reduce((a, b) => a + b, 0);
