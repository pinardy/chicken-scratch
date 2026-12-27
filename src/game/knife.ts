import { dist, lerp } from './geometry';
import { Snips, type Board, type Edge } from './snips';
import type { Vec } from './types';

/**
 * The knife. The engine makes one only on levels with `knives`, which is how many cuts the player has.
 *
 * The rules, so that a player can plan around them:
 *  - A cut is a straight swipe, and it is made when the finger comes up. It goes through everything drawn that it crosses, at every place where it does.
 *  - It cuts just what scissors cut and leaves just what they leave (snips.ts): any ink, the rope of a lift and vines, but never a piece or
 *    a bird, nor dots and lines shorter than 0.6 m. Both halves go on as they were, and are still one shape together.
 *  - A swipe takes one cut however much it goes through, and none at all if it goes through nothing.
 *  - What is behind chicken wire is safe from it, as it is from the pen.
 */

/** A swipe shorter than this (m) is only a tap. */
export const SWIPE_LEAST = 0.3;
/** How finely a swipe feels for chicken wire (m). */
const FEEL = 0.02;

export class Knife {
  /** Does the cutting, and knows about the scraps. */
  readonly blade: Snips;
  used = 0;

  constructor(
    board: Board,
    private readonly most: number,
    private readonly isBarred: (p: Vec) => boolean,
  ) {
    this.blade = new Snips(board, []);
  }

  /** How many cuts there are to go. */
  get left(): number {
    return this.most - this.used;
  }

  cut(from: Vec, to: Vec): boolean {
    if (this.left <= 0 || !isSwipe(from, to)) return false;
    let done = false;
    for (const edge of this.reach(from, to)) if (this.blade.slash(edge)) done = true;
    if (done) this.used++;
    return done;
  }

  /** Where a swipe would cut something, for the painter. */
  spots(from: Vec, to: Vec): Vec[] {
    return this.left > 0 && isSwipe(from, to) ? this.reach(from, to).flatMap((edge) => this.blade.spotsOn(edge)) : [];
  }

  /** The parts of a swipe that aren't behind chicken wire. */
  private reach(from: Vec, to: Vec): Edge[] {
    // No swipe is longer than this, unless a saved one has been meddled with.
    const n = Math.min(4000, Math.ceil(dist(from, to) / FEEL));
    const parts: Edge[] = [];
    let start: Vec | null = null;
    let last: Vec = from;
    for (let i = 0; i <= n; i++) {
      const p = i === n ? to : lerp(from, to, i / n);
      const free = !this.isBarred(p);
      if (free) start ??= p;
      if (start && (!free || i === n)) {
        parts.push([start, free ? p : last]);
        start = null;
      }
      last = p;
    }
    return parts;
  }
}

const isSwipe = (from: Vec, to: Vec) => dist(from, to) >= SWIPE_LEAST;

/** What a screen reader is told about it. */
export const describeKnife = (cuts: number): string =>
  `You have a knife for ${cuts === 1 ? 'one cut' : `${cuts} cuts`} through what is drawn. Take it with its button or the K key, then swipe across a line. The halves still count as one shape.`;
