import type { Attempt } from '../game/undo';
import { mischiefOf, talliesOf, type Mode } from './feats';
import { TALLIES, type Tallies } from './store';

/*
 * Keeping count over attempts. Undoing swaps in another attempt that has been played up to a moment earlier, with
 * everything that happened before that moment in its counters again. So each attempt is noted when it is first seen,
 * and only what it adds after that is new.
 */

/** What of each attempt has gone into the running totals. */
const counted = new WeakMap<Attempt, Tallies>();

/** Whether the attempt counts at all. A replay is the same thing twice, and levels that players build could be built for it. */
const counts = (game: Attempt, mode: Mode) => !game.playback && mode !== 'custom' && !game.level.free;

/** An attempt has come on screen. To be called before it moves on. */
export function sight(game: Attempt): void {
  if (!game.playback && !counted.has(game)) counted.set(game, talliesOf(game));
}

/**
 * What the attempt has done since it was last looked at: what it adds to the running totals, and the mischief it has been
 * up to. Null if that is nothing.
 */
export function settle(game: Attempt, mode: Mode): { feats: string[]; more: Partial<Tallies> } | null {
  if (!counts(game, mode)) return null;
  const now = talliesOf(game);
  const was = counted.get(game) ?? now;
  counted.set(game, now);
  const more = Object.fromEntries(TALLIES.flatMap((t) => (now[t] > was[t] ? [[t, now[t] - was[t]]] : []))) as Partial<Tallies>;
  const feats = mischiefOf(game);
  return feats.length || Object.keys(more).length ? { feats, more } : null;
}
