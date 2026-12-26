import type { Game } from '../engine';
import { BOARD_W } from '../types';

/** The lowest that the switch goes: on the strip of ground under the floor, with a little air below it. */
const LOWEST = -0.35;
/** Above this it would be where the opening note is (see noteSpot.ts). */
const HIGHEST = 4.5;
const STEP = 0.5;
/** Room to leave around it, and between it and the side of the board. */
const GAP = 0.15;
const INSET = 0.3;

/**
 * Where the switch for racing goes on a board that nothing has happened on yet: in a bottom corner, the left one for
 * choice, or as far up the side as it takes to cover none of the pieces. If it can't be helped, where it covers least.
 * `w` and `h` are its size in metres, `low` is how far up the board the bottom of the screen is. The answer is which
 * side, and how far up its bottom edge is from the floor.
 */
export function raceSpot(game: Game, w: number, h: number, low = 0): { right: boolean; y: number } {
  const boxes = game.pieces.filter(({ body }) => body.isActive()).flatMap(({ body }) => {
    const out = [];
    for (let f = body.getFixtureList(); f; f = f.getNext()) out.push(f.getAABB(0));
    return out;
  });
  const covers = (right: boolean, y: number) => {
    const x = right ? BOARD_W - INSET - w : INSET;
    return boxes.reduce((sum, { lowerBound: a, upperBound: b }) => {
      const across = Math.min(b.x, x + w + GAP) - Math.max(a.x, x - GAP);
      const up = Math.min(b.y, y + h + GAP) - Math.max(a.y, y - GAP);
      return sum + Math.max(0, across) * Math.max(0, up);
    }, 0);
  };
  let best = { right: false, y: low + LOWEST };
  let least = Infinity;
  for (let y = low + LOWEST; y + h <= low + HIGHEST && least > 0; y += STEP) {
    for (const right of [false, true]) {
      const c = covers(right, y);
      if (c < least) [best, least] = [{ right, y }, c];
    }
  }
  return best;
}
