import { nudgeStickers } from '../../stickers/store';

/** What two players have done together and against each other, kept on the device. Free of the engine, as the hub loads it. */
const KEY = 'chicken-scratch.duo.v1';

/** The boards for two pens together, in the order they are offered in. */
export const TOGETHER_IDS = ['meet', 'fair', 'sledge', 'hop', 'sign', 'ride'] as const;
export type TogetherId = (typeof TOGETHER_IDS)[number];

const MOST = 99_999;

export interface DuoLog {
  /** The most stars on each board that has been solved. */
  stars: Partial<Record<TogetherId, number>>;
  /** Matches of hen against fox that were played to the end, and how many each pen won. */
  matches: number;
  wins: [number, number];
  /** The number of the board that the next match begins with. */
  next: number;
}

const count = (v: unknown, most = MOST): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(most, Math.floor(v)) : 0);
const record = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

export function loadDuo(): DuoLog {
  let saved: unknown;
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    /* nothing there that can be read */
  }
  return cleanDuo(saved);
}

/** Whatever was saved may be anything. What doesn't look like a score is left out. */
export function cleanDuo(saved: unknown): DuoLog {
  const { stars, wins, next } = record(saved);
  const log: DuoLog = { stars: {}, matches: 0, wins: [0, 0], next: count(next) };
  for (const id of TOGETHER_IDS) {
    const n = Object.hasOwn(record(stars), id) ? count(record(stars)[id], 3) : 0;
    if (n) log.stars[id] = n;
  }
  if (Array.isArray(wins)) log.wins = [count(wins[0]), count(wins[1])];
  // Somebody has won every one of them.
  log.matches = log.wins[0] + log.wins[1];
  return log;
}

function save(log: DuoLog): DuoLog {
  try {
    const { stars, wins, next } = log;
    localStorage.setItem(KEY, JSON.stringify({ stars, wins, next }));
  } catch {
    /* counts for this visit only */
  }
  nudgeStickers();
  return log;
}

/** A board has been solved with so many stars. Read again first, as another tab may have done more meanwhile. */
export function solvedTogether(id: TogetherId, stars: number): DuoLog {
  const log = loadDuo();
  return save({ ...log, stars: { ...log.stars, [id]: Math.max(log.stars[id] ?? 0, count(stars, 3)) } });
}

/** A match has been won by that pen. */
export function wonMatch(pen: 0 | 1): DuoLog {
  const log = loadDuo();
  const wins: [number, number] = [log.wins[0], log.wins[1]];
  wins[pen]++;
  return save({ ...log, wins, matches: log.matches + 1 });
}

/** The next match is to begin with that board. */
export const comesNext = (next: number): DuoLog => save({ ...loadDuo(), next: count(next) });

/** What the hub says about this booth, or null before anyone has played there. */
export function duoBest(): string | null {
  const { stars, matches } = loadDuo();
  const solved = Object.keys(stars).length;
  const parts = [
    solved > 0 && `${solved} of ${TOGETHER_IDS.length} boards together`,
    matches > 0 && `${matches} ${matches === 1 ? 'match' : 'matches'} played`,
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : null;
}
