import { dist, lerp, nearestOnPath, pathLength, simplify } from './geometry';
import { inkCost } from './stroke';
import type { InkChoice, Vec } from './types';
import type { Attempt } from './undo';

/** A shape that is only shown on the board, not in it: what was drawn last time, or what a hint suggests. */
export interface Mark {
  /** Where it goes, in board coordinates. A single point means a dot. */
  points: Vec[];
  ink: InkChoice;
  /** Where it is pinned. */
  pins: Vec[];
  /** Not a place to draw but a shape to rub out, by its number among those drawn. There are no points then. */
  rub?: number;
}

/** About a pixel on a phone. Marks are for looking at, so the samples of a shaky hand can go. */
const SMOOTH = 0.035;
/** Shorter than this, the engine makes it a dot. */
const DOT = 0.1;
/** A pin further from the line than this went in after the shape had moved, and says nothing about where to draw it. */
const PINNED = 0.12;

/** The shapes of an attempt, where they were drawn and not where they ended up. */
export function marksOf({ inputs, shapes, pins }: Attempt): Mark[] {
  return inputs
    .filter((input) => input.type === 'shape')
    .map(({ points: line, ink }, i) => {
      const smooth = simplify(line, SMOOTH);
      const points = pathLength(smooth) < DOT ? [smooth[0]] : smooth;
      const at = pins.filter((pin) => pin.shape === shapes[i]).map((pin) => pin.at);
      return { points, ink, pins: at.filter((p) => dist(p, nearestOnPath(p, points)) < PINNED) };
    });
}

/*
  The ghost is the last try, shape by shape. A new attempt goes along with it: once its first shape has landed the
  ghost of the first goes, and so on, so the rest of a plan can be followed one by one.
*/

/** The ghost for a fresh start. A try with nothing in it isn't one, so then the earlier ghost stays. */
export function ghostAfterRestart(ghost: readonly Mark[], given: Attempt): readonly Mark[] {
  return given.shapes.length ? marksOf(given) : ghost;
}

/** The ghost once the last thing in `given` has been undone: what was just taken back, and then what was still to follow. */
export function ghostAfterUndo(ghost: readonly Mark[], given: Attempt): readonly Mark[] {
  return [...marksOf(given), ...ghost.slice(given.shapes.length)];
}

/** Two marks no part of which is further apart than this are in the same place. */
const SLACK = 0.9;

/** Whether the two are much the same: in the same ink and place, and about as heavy. */
export function alike(a: Mark, b: Mark): boolean {
  const strays = (from: Vec[], to: Vec[]) => dense(from).some((p) => dist(p, nearestOnPath(p, to)) > SLACK);
  const ratio = inkCost(a.points) / inkCost(b.points);
  return a.ink === b.ink && ratio > 0.5 && ratio < 2 && !strays(a.points, b.points) && !strays(b.points, a.points);
}

/** The same line with a point at least every quarter of a metre. */
function dense(line: Vec[]): Vec[] {
  return line.flatMap((p, i) => {
    if (i === 0) return [p];
    const n = Math.ceil(dist(line[i - 1], p) / 0.25);
    return Array.from({ length: n }, (_, k) => lerp(line[i - 1], p, (k + 1) / n));
  });
}

/** Back and forth over the same spot, for the weight of it. */
export function scribbled(points: Vec[]): boolean {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return pathLength(points) > 3.5 * Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
}
