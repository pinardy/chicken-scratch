/** Undo and redo over whole snapshots. Levels are small, so there is nothing to gain from diffs. */
export interface History<T> {
  past: T[];
  now: T;
  future: T[];
  /** What the latest edit was, and when: a run of the same edit (typing, a held arrow key) is one step. */
  tag?: string;
  at: number;
}

const DEPTH = 200;
const RUN = 900;

export const begin = <T>(now: T): History<T> => ({ past: [], now, future: [], at: -Infinity });

export function commit<T>(h: History<T>, now: T, tag?: string, at = 0): History<T> {
  if (now === h.now) return h;
  const sameRun = tag !== undefined && tag === h.tag && at - h.at < RUN;
  return { past: sameRun ? h.past : [...h.past, h.now].slice(-DEPTH), now, future: [], tag, at };
}

/** Change the present without adding a step, for things the author didn't do themselves. */
export const amend = <T>(h: History<T>, now: T): History<T> => ({ ...h, now });

export function undo<T>(h: History<T>): History<T> {
  if (h.past.length === 0) return h;
  return { past: h.past.slice(0, -1), now: h.past[h.past.length - 1], future: [h.now, ...h.future], at: -Infinity };
}

export function redo<T>(h: History<T>): History<T> {
  if (h.future.length === 0) return h;
  return { past: [...h.past, h.now], now: h.future[0], future: h.future.slice(1), at: -Infinity };
}
