import type { Attempt } from '../game/undo';
import { mischiefOf, talliesOf, type Mode } from './feats';
import { Ledger } from './ledger';
import type { Tallies, Tally } from './store';

/** What of each attempt has gone into the running totals. */
const ledger = new Ledger<Tally>(talliesOf);

/** Whether the attempt counts at all. A replay is the same thing twice, and levels that players build could be built for it. */
export const counts = (game: Attempt, mode: Mode): boolean => !game.playback && mode !== 'custom' && !game.level.free;

/** An attempt has come on screen. To be called before it moves on. */
export const sight = (game: Attempt): void => ledger.sight(game);

/**
 * What the attempt has done since it was last looked at: what it adds to the running totals, and the mischief it has been
 * up to. Null if that is nothing.
 */
export function settle(game: Attempt, mode: Mode): { feats: string[]; more: Partial<Tallies> } | null {
  if (!counts(game, mode)) return null;
  const more = ledger.more(game);
  const feats = mischiefOf(game);
  return feats.length || Object.keys(more).length ? { feats, more } : null;
}
