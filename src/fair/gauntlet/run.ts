/**
 * A run of the gauntlet, and how it is counted. Kept free of the engine and of the levels, as the fairground loads it.
 *
 * The rules, as the player meets them:
 *  - Five levels, each harder than the last or as hard, on one pot of ink. What is drawn is gone, also when the attempt fails.
 *  - Three lives. An attempt that fails, or is given up once there is something on the board, costs one.
 *  - The run ends with the last level, the last life or the last of the ink. An attempt that is under way when the pot runs
 *    dry may still make it.
 *  - 100 points for each level passed, and one for every percent of the pot that is left.
 *
 * Ink is kept in tenths of a metre, in whole numbers, so that it always adds up to what the gauge said. Nothing in here is
 * changed: every move makes a new run.
 */

export const STAGES = 5;
export const LIVES = 3;
export const POINTS = 100;
/** With no more than this in the pot there is not enough for a dot (DOT_INK in game/stroke.ts). */
export const DREGS = 3;

export type Kind = 'daily' | 'random';

export interface Run {
  /** Which day's five they are, or null for random ones. */
  day: number | null;
  /** The levels, by id. */
  levels: readonly string[];
  /** How much ink there was to begin with. */
  pot: number;
  lives: number;
  /** How many levels are passed. The next one is the one being played. */
  passed: number;
  /** The ink that has gone into each level, in all attempts at it that are over. */
  used: readonly number[];
  /** What the attempt under way has taken so far, or null before the player has done anything. */
  trying: number | null;
}

/** What it is all for: a run as it is kept in the book of records. */
export interface Score {
  passed: number;
  /** Percent of the pot that was left. */
  ink: number;
  lives: number;
}

export const tenths = (metres: number): number => Math.round(metres * 10);
/** "2.4 m", which stays on one line. */
export const inkText = (ink: number): string => `${(ink / 10).toFixed(1)}\u00a0m`;
export const livesText = (n: number): string => (n === 0 ? 'no lives' : n === 1 ? '1 life' : `${n} lives`);

const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);

export const newRun = (levels: readonly string[], pot: number, day: number | null = null): Run => ({
  day,
  levels,
  pot,
  lives: LIVES,
  passed: 0,
  used: levels.map(() => 0),
  trying: null,
});

export const inkLeft = ({ pot, used, trying }: Run): number => Math.max(0, pot - sum(used) - (trying ?? 0));

/** How the run came to its end, or null while it goes on. */
export function endOf(run: Run): 'passed' | 'lives' | 'ink' | null {
  if (run.passed >= run.levels.length) return 'passed';
  if (run.lives <= 0) return 'lives';
  return run.trying === null && inkLeft(run) <= DREGS ? 'ink' : null;
}

/** How it would end if the attempt under way were given up now, or null if there would be another try. */
export const endIfLost = (run: Run): ReturnType<typeof endOf> => endOf(lose(run));

/** What became of a level in a run that is over. One that came up when the ink was gone already was never played. */
export function fateOf(run: Run, at: number): 'passed' | 'failed' | 'unseen' {
  if (at < run.passed) return 'passed';
  return at === run.passed && (run.lives <= 0 || run.used[at] > 0) ? 'failed' : 'unseen';
}

// ---------------------------------------------------------------- moves

/** The attempt under way has taken this much ink so far. */
export const spend = (run: Run, ink: number): Run => (run.trying === ink || endOf(run) ? run : { ...run, trying: ink });

const closed = (run: Run): Run => ({ ...run, used: run.used.map((ink, i) => (i === run.passed ? ink + (run.trying ?? 0) : ink)), trying: null });

/** The attempt under way made it. */
export const pass = (run: Run): Run => (endOf(run) ? run : { ...closed(run), passed: run.passed + 1 });

/** The attempt under way failed, or was given up. */
export const lose = (run: Run): Run => (endOf(run) ? run : { ...closed(run), lives: run.lives - 1 });

/** Back at a run that was left with something on the board. That is gone, so it counts as given up. */
export const comeBack = (run: Run): Run => (run.trying === null ? run : lose(run));

// ---------------------------------------------------------------- score

export const scoreOf = (run: Run): Score => ({ passed: run.passed, ink: Math.floor((100 * inkLeft(run)) / run.pot), lives: run.lives });

/** Levels first, then ink, which can never be worth a whole level. Without a level the ink that is left is no merit. */
export const pointsOf = ({ passed, ink }: Score): number => (passed ? passed * POINTS + Math.min(ink, POINTS - 1) : 0);

/** Whether `a` beats `b`. Between two runs with the same points it is the lives that decide. */
export const beats = (a: Score, b: Score): boolean => pointsOf(a) > pointsOf(b) || (pointsOf(a) === pointsOf(b) && a.lives > b.lives);
