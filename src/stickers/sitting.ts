import type { LevelDef } from '../game/types';
import type { Mode } from './feats';

/**
 * What only counts in one sitting: from when the game is opened until it is closed or loaded again. Kept in memory, and
 * nowhere else.
 */
export class Sitting {
  /** The levels that were won with three stars one after the other, latest last. */
  private run: string[] = [];
  private readonly worlds = new Set<'moon' | 'storm' | 'upside'>();

  /** A level was won. Returns the stickers that this sitting is now good for. Losing in between does no harm. */
  won(level: Pick<LevelDef, 'id' | 'moon' | 'storm' | 'upside'>, stars: number, mode: Mode): string[] {
    if (mode === 'custom') return [];
    if (level.moon) this.worlds.add('moon');
    if (level.storm) this.worlds.add('storm');
    if (level.upside?.length) this.worlds.add('upside');
    // Only where stars are what is played for. The same level again is neither one more nor the end of the run.
    if (mode === 'barn' || mode === 'daily') {
      if (stars < 3) this.run = [];
      else if (!this.run.includes(level.id)) this.run.push(level.id);
    }
    return [...(this.run.length >= 3 ? ['hat-trick'] : []), ...(this.worlds.size === 3 ? ['all-weather'] : [])];
  }
}

export const sitting = new Sitting();
