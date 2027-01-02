import type { DrawnShape } from './engine';
import { lerp } from './geometry';
import { DOT_R, HALF } from './stroke';
import { BOARD_W, type Vec } from './types';

/**
 * The mirror. The engine makes a Mirror only on levels with `mirror`.
 *
 * It stands down the middle of the board, and copies one thing: the pen. The rules, so that a player can plan around them:
 *  - Whatever is drawn on one side appears on the other at the same moment, the other way round. It is as solid as what was
 *    drawn. The two count as one shape, and the ink is paid for once.
 *  - The pen can't go through the mirror. A line stops there, right up against its reflection.
 *  - Where something solid is in the way, on either side, both lines stop. So a shape and its reflection are always alike.
 *  - Chicken wire keeps out the pen, and not the reflection: what can't be drawn on one side may well be drawn on the other.
 *  - Once they are on the board the two go their own ways. A pin, the eraser, scissors or fire only ever get the one that they get at.
 *  - Each ties or sticks by itself to what is near it. That may be the other one, where they meet at the mirror.
 *  - Nothing else takes any notice of the mirror: things pass it, and slingshots pull on one side only.
 */

/** Where it stands. */
export const MIRROR_X = BOARD_W / 2;
/** This much stays free on both sides of it (m), so that a shape and its reflection never begin inside each other. */
const GAP = 0.02;
/** How close to it the middle of a line can get, and that of a dot. */
export const LINE_EDGE = HALF + GAP;
export const DOT_EDGE = DOT_R + GAP;
/** A pointer no further past it than this (m) has only slipped, and the line goes on along the mirror. */
const SLIP = 0.35;

/** The same place on the other side. */
export const across = ([x, y]: Vec): Vec => [BOARD_W - x, y];
export const reflect = (line: Vec[]): Vec[] => line.map(across);

export class Mirror {
  /** What is being looked at is on the far side, where chicken wire doesn't count. */
  beyond = false;

  /** Look at something, or do it, on behalf of the reflection. */
  forTwin<T>(what: () => T): T {
    this.beyond = true;
    try {
      return what();
    } finally {
      this.beyond = false;
    }
  }

  /** Where a line can begin for a press at p. */
  aside([x, y]: Vec, half = HALF): Vec {
    const edge = half + GAP;
    return x > MIRROR_X ? [Math.max(x, MIRROR_X + edge), y] : [Math.min(x, MIRROR_X - edge), y];
  }

  /** The same for a tap: a dot is wider than a line. */
  asideDot(p: Vec, r = DOT_R): Vec {
    return this.aside(p, r);
  }

  /** How far a line that has got to `from` can go on towards p, and whether the pointer has left it behind at the mirror. */
  hold(from: Vec, p: Vec, half = HALF): { to: Vec; left: boolean } {
    const side = from[0] > MIRROR_X ? 1 : -1;
    const room = (x: number) => side * (x - MIRROR_X) - (half + GAP);
    const [here, there] = [Math.max(0, room(from[0])), room(p[0])];
    if (there >= 0) return { to: p, left: false };
    const edge = MIRROR_X + side * (half + GAP);
    if (there > -SLIP - (half + GAP)) return { to: [edge, p[1]], left: false };
    return { to: [edge, lerp(from, p, here / (here - there))[1]], left: true };
  }
}

/** A drawn shape together with its reflection, if it has one. */
export const pairOf = (shape: DrawnShape, drawn: readonly DrawnShape[]): DrawnShape[] => [shape, ...drawn.filter((d) => d.twin === shape)];

/** What a screen reader is told about it. */
export const describeMirror = () => 'A mirror stands down the middle. Whatever you draw on one side appears on the other as well, the other way round.';
