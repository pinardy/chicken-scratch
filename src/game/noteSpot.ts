import { AABB, Vec2 } from 'planck';
import type { Game } from './engine';
import { framesOf } from './panels';
import { sunOf } from './render/backdrop';
import { DIAL } from './render/daynight';
import { BADGE, badgeAt } from './storm';
import { BOARD_H } from './types';

/** All in metres, on the board: the top edge, and how wide and tall the note is. */
export interface Note {
  top: number;
  w: number;
  h: number;
}

/** Notes go no lower than this: further down is where the player looks for the hen, and draws. */
const LOWEST = 5;
const STEP = 0.25;
/** Room to leave around it. */
const GAP = 0.15;

/**
 * Where the top edge of a note goes that lies across the middle of the board: as high up as it can without covering any
 * of the pieces, or where it covers the least of them if there is no such place.
 * `low` is how far up the board the bottom of the screen is.
 */
export function clearTop(game: Game, centre: number, { top, w, h }: Note, low = 0): number {
  const boxes = game.pieces.filter(({ body }) => body.isActive()).flatMap(({ body }) => {
    const out = [];
    for (let f = body.getFixtureList(); f; f = f.getNext()) out.push(f.getAABB(0));
    return out;
  });
  // Small boards leave no room that is quite clear. Rather over a shelf there than over a hen or into her basket, so the whole of those counts, and for more.
  if (game.panels) for (const { def: { shape }, body } of game.pieces) {
    if (shape.kind !== 'ball' && shape.kind !== 'cup') continue;
    const { x, y } = body.getPosition();
    const [w, h] = shape.kind === 'ball' ? [shape.r, shape.r] : [shape.w / 2, shape.h / 2];
    for (let i = 0; i < 4; i++) boxes.push(new AABB(new Vec2(x - w, y - h), new Vec2(x + w, y + h)));
  }
  if (game.storm?.peak) {
    const [x, y] = badgeAt(game.storm.peak.at, low);
    boxes.push(new AABB(new Vec2(x - BADGE, y - BADGE), new Vec2(x + BADGE, y + BADGE)));
  }
  if (game.daynight?.turns) {
    const [x, y] = sunOf(game.level);
    boxes.push(new AABB(new Vec2(x - DIAL, y + low - DIAL), new Vec2(x + DIAL, y + low + DIAL)));
  }
  // The frame between two small boards is what such a level is about.
  if (game.panels) for (const f of framesOf(game.panels.cut)) boxes.push(new AABB(new Vec2(f.x, f.y), new Vec2(f.x + f.w, f.y + f.h)));
  // A portal is no body. All of its arrow is to be seen.
  for (const { from, to } of game.portals?.lines ?? []) boxes.push(new AABB(new Vec2(Math.min(from[0], to[0]) - 0.4, Math.min(from[1], to[1]) - 0.4), new Vec2(Math.max(from[0], to[0]) + 0.4, Math.max(from[1], to[1]) + 0.4)));
  const covers = (y: number) =>
    boxes.reduce((sum, { lowerBound: a, upperBound: b }) => {
      const across = Math.min(b.x, centre + w / 2 + GAP) - Math.max(a.x, centre - w / 2 - GAP);
      const down = Math.min(b.y, y + GAP) - Math.max(a.y, y - h - GAP);
      return sum + Math.max(0, across) * Math.max(0, down);
    }, 0);
  let best = Math.min(top, BOARD_H + low);
  let least = covers(best);
  for (let y = best - STEP; least > 0 && y - h > LOWEST + low; y -= STEP) {
    const c = covers(y);
    if (c < least) [best, least] = [y, c];
  }
  return best;
}
