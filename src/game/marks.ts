import { isAsleep } from './animals';
import { dist, lerp, nearestOnPath, pathLength, simplify } from './geometry';
import { pairOf, reflect } from './mirror';
import { pouchAt } from './sling';
import { inkCost } from './stroke';
import type { InkChoice, LevelDef, StampId, Vec } from './types';
import type { Attempt } from './undo';

/** A shape that is only shown on the board, not in it: what was drawn last time, or what a hint suggests. */
export interface Mark {
  /** Where it goes, in board coordinates. A single point means a dot. */
  points: Vec[];
  ink: InkChoice;
  /** Where it is pinned. */
  pins: Vec[];
  /** On levels with a mirror: its reflection, which nobody has to draw. */
  twin?: Vec[];
  /** Not a place to draw but a shape to rub out, by its number among those drawn. There are no points then. */
  rub?: number;
  /** Not a place to draw but a slingshot to pull back, from its pouch to there. There are no points then either. */
  pull?: { from: Vec; to: Vec };
  /** Which ready-made shape it is, on levels with those. */
  stamp?: StampId;
  /** With glider ink, and on levels with a sheepdog: where the pen came up, as that is where it goes. */
  ends?: Vec;
}

/** About a pixel on a phone. Marks are for looking at, so the samples of a shaky hand can go. */
const SMOOTH = 0.035;
/** Shorter than this, the engine makes it a dot. */
const DOT = 0.1;
/** A pin further from the line than this went in after the shape had moved, and says nothing about where to draw it. */
const PINNED = 0.12;

/** The mark for pulling the slingshot with that number. */
export function pullMark(level: LevelDef, sling: number, to: Vec): Mark {
  const def = level.pieces.filter((p) => p.sling)[sling];
  return { points: [], ink: 'normal', pins: [], pull: { from: def ? pouchAt(def) : to, to } };
}

/** The shapes of an attempt, where they were drawn and not where they ended up, and its pulls on slingshots. */
export function marksOf({ level, inputs, shapes, drawn, pins }: Attempt): Mark[] {
  let i = -1;
  return inputs
    .filter((input) => input.type === 'shape' || input.type === 'shot')
    .map((input) => {
      if (input.type === 'shot') return pullMark(level, input.pull.sling, input.pull.to);
      i++;
      const { points: line, ink, stamp } = input;
      const smooth = simplify(line, SMOOTH);
      const points = pathLength(smooth) < DOT ? [smooth[0]] : smooth;
      const twin = level.mirror && reflect(points);
      const both = shapes[i] ? pairOf(shapes[i], drawn) : [];
      const at = pins.filter((pin) => both.includes(pin.shape)).map((pin) => pin.at);
      const near = (p: Vec) => [points, ...(twin ? [twin] : [])].some((line) => dist(p, nearestOnPath(p, line)) < PINNED);
      return { points, ink, pins: at.filter(near), ...(stamp && { stamp }), ...(twin && { twin }), ...endsOf(level, points, ink) };
    });
}

/** On levels where it matters which way round a line is drawn. */
export const endsOf = (level: LevelDef, points: Vec[], ink?: InkChoice): Pick<Mark, 'ends'> =>
  (ink === 'glider' && points.length > 1) || (points.length && level.pieces.some((p) => p.shape.kind === 'dog' && !isAsleep(p))) ? { ends: points[points.length - 1] } : {};

/*
  The ghost is the last try, shape by shape. A new attempt goes along with it: once its first shape has landed the
  ghost of the first goes, and so on, so the rest of a plan can be followed one by one.
*/

/** The ghost for a fresh start. A try with nothing in it isn't one, so then the earlier ghost stays. */
export function ghostAfterRestart(ghost: readonly Mark[], given: Attempt): readonly Mark[] {
  const marks = marksOf(given);
  return marks.length ? marks : ghost;
}

/** The ghost once the last thing in `given` has been undone: what was just taken back, and then what was still to follow. */
export function ghostAfterUndo(ghost: readonly Mark[], given: Attempt): readonly Mark[] {
  const marks = marksOf(given);
  return [...marks, ...ghost.slice(marks.length)];
}

/** How far apart two pulls on a slingshot can end and still send things much the same way (metres). */
const SAME_PULL = 0.4;
/** Two marks no part of which is further apart than this are in the same place. */
const SLACK = 0.9;
/** A ready-made shape can be put exactly where it goes, and which way it is turned matters. */
const STAMP_SLACK = 0.45;

/** Whether the two are much the same: in the same ink and place, and about as heavy. */
export function alike(a: Mark, b: Mark): boolean {
  if (a.pull || b.pull) return Boolean(a.pull && b.pull) && dist(a.pull!.from, b.pull!.from) < 0.01 && dist(a.pull!.to, b.pull!.to) < SAME_PULL;
  if (a.stamp !== b.stamp) return false;
  if (a.ends && b.ends && dist(a.ends, b.ends) > SLACK) return false;
  const slack = a.stamp ? STAMP_SLACK : SLACK;
  const strays = (from: Vec[], to: Vec[]) => dense(from).some((p) => dist(p, nearestOnPath(p, to)) > slack);
  const ratio = inkCost(a.points) / inkCost(b.points);
  // In a mirror it doesn't matter on which side it was drawn.
  return a.ink === b.ink && ratio > 0.5 && ratio < 2 && [b.points, ...(a.twin && b.twin ? [b.twin] : [])].some((line) => !strays(a.points, line) && !strays(line, a.points));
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
