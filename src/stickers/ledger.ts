import type { Attempt } from '../game/undo';

/** What an attempt has come to so far, thing by thing. Whatever is left out is nothing. */
export type Counts<K extends string = string> = Partial<Record<K, number>>;

/**
 * Keeping count over attempts. Undoing swaps in another attempt that has been played up to a moment earlier, with
 * everything that happened before that moment in its counters again. So each attempt is noted when it is first seen,
 * and only what it adds after that is new. A replay is the same thing twice, and never counts.
 */
export class Ledger<K extends string = string> {
  /** What of each attempt has been counted. */
  private readonly counted = new WeakMap<Attempt, Counts<K>>();

  constructor(private readonly of: (game: Attempt) => Counts<K>) {}

  /** An attempt has come on screen. To be called before it moves on. */
  sight(game: Attempt): void {
    if (!game.playback && !this.counted.has(game)) this.counted.set(game, this.of(game));
  }

  /** What the attempt has done since it was last asked about. */
  more(game: Attempt): Counts<K> {
    if (game.playback) return {};
    const now = this.of(game);
    const was = this.counted.get(game) ?? now;
    this.counted.set(game, now);
    return Object.fromEntries((Object.keys(now) as K[]).flatMap((k) => (now[k]! > (was[k] ?? 0) ? [[k, now[k]! - (was[k] ?? 0)]] : []))) as Counts<K>;
  }
}
