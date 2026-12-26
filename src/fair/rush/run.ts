/**
 * A boss rush, and how it is counted. Kept free of the engine and of the levels, as the fairground loads it.
 *
 * The rules, as the player meets them:
 *  - Bosses that the player has beaten in the barn, one after another, against the clock.
 *  - The clock is the level's own. It starts when the first shape lands (or with Let go) and stops at the win, so looking a board
 *    over costs nothing, and neither does a pause. The times of all the bosses are added up.
 *  - An attempt that is lost, or given up once its clock is running, puts PENALTY on the run's clock. Its own time is forgotten.
 *    On a tall board, going back to the last flag is giving up as well, and costs the same.
 *  - There is no undo, which would turn the clock back with it, and no hint.
 *  - A stumble only ever costs time, so every run can be finished. It is kept after each boss, to be gone on with later.
 *  - A medal for the time: gold for the bosses' own time targets added up, and so much more for each boss for silver and bronze.
 *
 * Time is kept in tenths of a second, in whole numbers, so that the splits always add up to the total. Nothing in here is
 * changed: every move makes a new run.
 */

/** So many beaten bosses open the booth, and with more than `SHORT` of them there is a full rush as well. */
export const OPENS_AT = 3;
export const SHORT = 5;
/** What an attempt that is lost or given up costs, in tenths of a second, and in words. */
export const PENALTY = 200;
export const COST = `${PENALTY / 10} seconds`;

export type Kind = 'short' | 'full';

export interface Run {
  /** Which day's bosses they are, or null for the full rush. */
  day: number | null;
  /** The bosses, by the id of their level. */
  bosses: readonly string[];
  /** What each boss that is beaten took. The next one is the one being played. */
  times: readonly number[];
  /** How many attempts at each boss were lost or given up. */
  slips: readonly number[];
  /** The clock of the attempt under way is running. */
  trying: boolean;
}

/** A run as it is kept in the book of records. `par` is what the gold medal took for those bosses then. */
export interface Score {
  bosses: number;
  time: number;
  par: number;
}

export type Medal = 'gold' | 'silver' | 'bronze';
export const MEDALS: readonly Medal[] = ['gold', 'silver', 'bronze'];
/** How far over its time target a boss may be on average, in tenths of a second. A slip for every other boss is silver at that pace still. */
export const OVER: Record<Medal, number> = { gold: 0, silver: PENALTY / 2, bronze: (3 * PENALTY) / 2 };

/** Rounded down, as the clock on the board is: what stood there at the win is what counts. */
export const tenths = (seconds: number): number => Math.floor(seconds * 10);
const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);
const two = (n: number) => String(n).padStart(2, '0');

/** "41.3 s", "2:41.3" or "1:02:41.3", none of which break over two lines. */
export function timeText(time: number): string {
  const [h, m, s] = [Math.floor(time / 36000), Math.floor(time / 600) % 60, ((time % 600) / 10).toFixed(1)];
  if (time < 600) return `${s}\u00a0s`;
  return `${h ? `${h}:${two(m)}` : m}:${s.padStart(4, '0')}`;
}
export const slipsText = (n: number): string => (n === 0 ? 'no slips' : n === 1 ? '1 slip' : `${n} slips`);
export const bossesText = (n: number): string => (n === 1 ? '1 boss' : `${n} bosses`);

export const newRun = (bosses: readonly string[], day: number | null = null): Run => ({ day, bosses, times: [], slips: bosses.map(() => 0), trying: false });

/** How many bosses are beaten, which is also the place of the one that is up. */
export const beaten = (run: Run): number => run.times.length;
export const isOver = (run: Run): boolean => beaten(run) >= run.bosses.length;
export const slipsOf = (run: Run): number => sum(run.slips);
/** What a boss has put on the clock so far: its time, once it is beaten, and what the slips cost. */
export const splitOf = (run: Run, at: number): number => (run.times[at] ?? 0) + PENALTY * (run.slips[at] ?? 0);
export const totalOf = (run: Run): number => sum(run.times) + PENALTY * slipsOf(run);

// ---------------------------------------------------------------- moves

/** The clock of the attempt under way has started. */
export const begin = (run: Run): Run => (run.trying || isOver(run) ? run : { ...run, trying: true });

/** The attempt under way was lost, or given up. Before its clock runs there is nothing to give up. */
export const slip = (run: Run): Run =>
  run.trying && !isOver(run) ? { ...run, slips: run.slips.map((n, i) => (i === beaten(run) ? n + 1 : n)), trying: false } : run;

/** The attempt under way made it, in so many tenths of a second. */
export const pass = (run: Run, time: number): Run => (isOver(run) ? run : { ...run, times: [...run.times, Math.max(0, Math.round(time))], trying: false });

/** Back at a run that was left while the clock ran. That attempt is gone, so it counts as given up. */
export const comeBack = slip;

// ---------------------------------------------------------------- score

export const scoreOf = (run: Run, par: number): Score => ({ bosses: run.bosses.length, time: totalOf(run), par });

/** The time to stay under for a medal. */
export const lineFor = (medal: Medal, { par, bosses }: Pick<Score, 'par' | 'bosses'>): number => par + OVER[medal] * bosses;
export const medalOf = (score: Score): Medal | null => MEDALS.find((medal) => score.time <= lineFor(medal, score)) ?? null;

/** Whether `a` beats `b` where the bosses are the same, or more of the same: more bosses first, then less time. */
export const beats = (a: Score, b: Score): boolean => a.bosses > b.bosses || (a.bosses === b.bosses && a.time < b.time);

/** Tenths of a second over the gold medal for each boss. It tells which of two runs with other bosses was the better one. */
const pace = ({ time, par, bosses }: Score): number => (time - par) / Math.max(1, bosses);
export const outpaces = (a: Score, b: Score): boolean => pace(a) < pace(b);
