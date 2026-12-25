import type { PieceDef, Vec } from '../../game/types';

/** What a golf course is laid out with: turf on earth, tees that take a real push, and the nest. */

/** A block of ground from x0 to x1, its grass at `top`. */
export const turf = (id: string, x0: number, x1: number, top: number, bottom = 0): PieceDef => ({
  id,
  shape: { kind: 'box', w: x1 - x0, h: top - bottom },
  x: (x0 + x1) / 2,
  y: (top + bottom) / 2,
  fixed: true,
});

/** A shelf whose top runs from one point to another, left to right. */
export function slope(id: string, [x0, y0]: Vec, [x1, y1]: Vec, h = 0.3): PieceDef {
  const w = Math.hypot(x1 - x0, y1 - y0);
  const [ux, uy] = [(x1 - x0) / w, (y1 - y0) / w];
  return {
    id,
    shape: { kind: 'box', w, h },
    x: (x0 + x1) / 2 + (uy * h) / 2,
    y: (y0 + y1) / 2 - (ux * h) / 2,
    angle: (Math.atan2(uy, ux) * 180) / Math.PI,
    fixed: true,
  };
}

/** A little ridge on the turf, so that it takes more than a tap to get her over it. */
export const ridge = (id: string, x: number, top: number, h = 0.12, half = 0.3): PieceDef => ({
  id,
  shape: { kind: 'poly', points: [[-half, 0], [half, 0], [0, h]] },
  x,
  y: top,
  fixed: true,
});

const R = 0.45;

/** Standing on a floor at this height. */
export const hen = (x: number, top: number): PieceDef => ({ id: 'hen', shape: { kind: 'ball', r: R }, x, y: top + R, skin: 'hen' });

/** On a shelf made with the same two points, `along` metres from its left end. */
export function henOn([x0, y0]: Vec, [x1, y1]: Vec, along: number): PieceDef {
  const w = Math.hypot(x1 - x0, y1 - y0);
  const [ux, uy] = [(x1 - x0) / w, (y1 - y0) / w];
  // A hair above it: two things that start out exactly touching are pushed apart.
  return { ...hen(0, 0), x: x0 + ux * along - uy * (R + 0.005), y: y0 + uy * along + ux * (R + 0.005) };
}

export const NEST_W = 2;
const NEST_H = 1.3;

/** The hole: a nest let into the ground, from x0 to x0 + NEST_W, with its rim at `top`. */
export const nest = (x0: number, top: number): PieceDef => ({
  id: 'nest',
  shape: { kind: 'cup', w: NEST_W, h: NEST_H, t: 0.2 },
  x: x0 + NEST_W / 2,
  y: top - NEST_H / 2,
  skin: 'basket',
  fixed: true,
});

/** The nest with the ground it is dug into. */
export const sunk = (x0: number, top: number): PieceDef[] => (top - NEST_H < 0.05 ? [nest(x0, top)] : [turf('bed', x0, x0 + NEST_W, top - NEST_H), nest(x0, top)]);
