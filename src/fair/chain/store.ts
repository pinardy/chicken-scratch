import { BOARD_H, BOARD_W, type Vec } from '../../game/types';
import { MEDALS } from './medals';

/** The player's best on each board, kept on the device. Free of the engine, as the hub reads it too. */
const KEY = 'chicken-scratch.chain.v1';
/** More than any line that can be drawn has. */
const MOST_POINTS = 800;
/** Bests on surprise boards are kept for the last so many. */
export const MOST_SURPRISES = 30;
/** No board has this much to give. Anything above it was not scored in the game. */
const MOST_SCORE = 100_000;

export interface Best {
  score: number;
  /** The line that did it, to be shown on the board next time. */
  line: Vec[];
}

export interface ChainLog {
  best: Record<string, Best>;
  /** The board the player was at last. */
  last?: string;
}

// ------------------------------------------------------------ surprise boards by number

/** Surprise boards are numbered from 1 up to this. */
export const MOST_SEED = 9999;
const PREFIX = 'surprise-';
export const surpriseId = (seed: number): string => PREFIX + seed;
export const seedOf = (id: string): number | null => {
  const n = id.startsWith(PREFIX) ? Number(id.slice(PREFIX.length)) : NaN;
  return Number.isInteger(n) && n >= 1 && n <= MOST_SEED && id === surpriseId(n) ? n : null;
};

const isBoard = (id: unknown): id is string => typeof id === 'string' && (Object.hasOwn(MEDALS, id) || seedOf(id) !== null);

// --------------------------------------------------------------------- reading and writing

function cleanBest(v: unknown): Best | null {
  const { score, line } = (typeof v === 'object' && v !== null ? v : {}) as { score?: unknown; line?: unknown };
  if (typeof score !== 'number' || !Number.isInteger(score) || score <= 0 || score > MOST_SCORE) return null;
  if (!Array.isArray(line) || line.length === 0 || line.length > MOST_POINTS) return null;
  const on = (n: unknown, most: number) => typeof n === 'number' && n >= 0 && n <= most;
  if (!line.every((p: unknown) => Array.isArray(p) && p.length === 2 && on(p[0], BOARD_W) && on(p[1], BOARD_H))) return null;
  return { score, line: line as Vec[] };
}

/** Whatever was saved may be anything. What doesn't look like a best is left out. */
export function cleanChain(saved: unknown): ChainLog {
  const log: ChainLog = { best: {} };
  const data = (typeof saved === 'object' ? saved : null) as { best?: unknown; last?: unknown } | null;
  if (typeof data?.best === 'object' && data.best !== null) {
    for (const [id, v] of Object.entries(data.best)) {
      const best = isBoard(id) ? cleanBest(v) : null;
      if (best) log.best[id] = best;
    }
  }
  if (isBoard(data?.last)) log.last = data.last;
  return log;
}

export function loadChain(): ChainLog {
  try {
    return cleanChain(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    /* Storage is switched off, or what is in it is no good. */
    return { best: {} };
  }
}

export function saveChain(log: ChainLog): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(log));
  } catch {
    /* Storage is full or switched off. Then the scores are there for today only. */
  }
}

/** The log with this score in it, if it beats what is there. */
export function withScore(log: ChainLog, id: string, score: number, line: Vec[]): ChainLog {
  if (score <= (log.best[id]?.score ?? 0)) return log;
  const { [id]: _, ...others } = log.best;
  const cm = (v: number, most: number) => Math.min(most, Math.max(0, Math.round(v * 100) / 100));
  const every = Math.ceil(line.length / MOST_POINTS);
  const kept = line.filter((_, i) => i % every === 0 || i === line.length - 1).slice(-MOST_POINTS).map(([x, y]): Vec => [cm(x, BOARD_W), cm(y, BOARD_H)]);
  const best = { ...others, [id]: { score, line: kept } };
  // The newest are at the end.
  const surprises = Object.keys(best).filter((k) => seedOf(k) !== null);
  for (const old of surprises.slice(0, -MOST_SURPRISES)) delete best[old];
  return { ...log, best };
}
