import { nudgeStickers } from '../../stickers/store';

/** What the player did best at the endless climb, kept on the device. Free of the engine, as the hub loads it. */
const KEY = 'chicken-scratch.climb.v1';
/** Higher than this nobody gets, so it can't be true. */
const SKY = 99_999;

export interface ClimbBest {
  /** The furthest up, in whole metres. */
  height: number;
  /** The most corn in one climb. */
  corn: number;
}

const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.min(SKY, Math.floor(v)) : 0);

/** Whatever was saved may be anything. What is no count is none. */
export function cleanClimb(saved: unknown): ClimbBest {
  const { height, corn } = (saved && typeof saved === 'object' ? saved : {}) as Record<string, unknown>;
  return { height: count(height), corn: count(corn) };
}

export function loadClimb(): ClimbBest {
  let saved: unknown;
  try {
    saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    /* nothing there that can be read */
  }
  return cleanClimb(saved);
}

/** Take a climb into account. Returns what is best from now on. */
export function saveClimb(height: number, corn: number): ClimbBest {
  // Read again, as another tab may have done better meanwhile.
  const was = loadClimb();
  const now = { height: Math.max(was.height, count(height)), corn: Math.max(was.corn, count(corn)) };
  try {
    localStorage.setItem(KEY, JSON.stringify(now));
  } catch {
    /* counts for this visit only */
  }
  nudgeStickers();
  return now;
}

/** What the hub says about the player's best at this booth, or null before there is one. */
export const climbBest = (): string | null => {
  const { height } = loadClimb();
  return height ? `Best climb: ${height} m` : null;
};
