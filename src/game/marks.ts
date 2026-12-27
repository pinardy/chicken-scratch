import { isAsleep } from './animals';
import { dist, lerp, nearestOnPath, pathLength, simplify } from './geometry';
import { pairOf, reflect } from './mirror';
import { pouchAt } from './sling';
import { inkCost } from './stroke';
import type { InkChoice, LevelDef, StampId, Vec } from './types';
import type { Attempt, Input } from './undo';

/** A shape that is only shown on the board, not in it: what a hint suggests, or what was drawn, to compare it with that. */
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
  /** Nor are these: a cut to make, something to whistle at, or where to put the piece that can be put somewhere. */
  cut?: { from: Vec; to: Vec };
  whistle?: Vec;
  place?: Vec;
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

/** The mark for something that isn't drawn: a cut, a whistle or a placing. */
export const actMark = (act: Pick<Mark, 'cut' | 'whistle' | 'place'>): Mark => ({ points: [], ink: 'normal', pins: [], ...act });

type Marked = Extract<Input, { type: 'shape' | 'shot' | 'cut' | 'whistle' | 'place' }>;
/** Whether this is something there is a mark for. */
export const isMarked = (input: Input): input is Marked => ['shape', 'shot', 'cut', 'whistle', 'place'].includes(input.type);

/** The shapes of an attempt, where they were drawn and not where they ended up, its pulls on slingshots, and whatever else the player did there. */
export function marksOf({ level, inputs, shapes, drawn, pins }: Attempt): Mark[] {
  let i = -1;
  return inputs
    .filter(isMarked)
    .map((input) => {
      if (input.type === 'shot') return pullMark(level, input.pull.sling, input.pull.to);
      if (input.type === 'cut') return actMark({ cut: { from: input.from, to: input.to } });
      if (input.type === 'whistle') return actMark({ whistle: input.at });
      if (input.type === 'place') return actMark({ place: input.at });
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

/** How far apart two pulls on a slingshot can end and still send things much the same way (metres). */
const SAME_PULL = 0.4;
/** Two marks no part of which is further apart than this are in the same place. */
const SLACK = 0.9;
/** A ready-made shape can be put exactly where it goes, and which way it is turned matters. */
const STAMP_SLACK = 0.45;

/** Two cuts of which one lies along the other, give or take this much, are the same. */
const SAME_CUT = 0.6;
type Edge = NonNullable<Mark['cut']>;

/** And so can a piece. */
const PLACE_SLACK = 0.3;

/** Whether the two are much the same: in the same ink and place, and about as heavy. */
export function alike(a: Mark, b: Mark): boolean {
  if (a.pull || b.pull) return Boolean(a.pull && b.pull) && dist(a.pull!.from, b.pull!.from) < 0.01 && dist(a.pull!.to, b.pull!.to) < SAME_PULL;
  if (a.cut || b.cut) {
    if (!a.cut || !b.cut) return false;
    // How far a swipe runs on at either end makes no difference, and neither does which way it goes. What counts is that it goes through the same place.
    const strays = (p: Edge, q: Edge) => [0.3, 0.7].some((t) => dist(lerp(p.from, p.to, t), nearestOnPath(lerp(p.from, p.to, t), [q.from, q.to])) > SAME_CUT);
    // One along what the other goes across is another cut altogether.
    const along = ({ from, to }: Edge): Vec => [(to[0] - from[0]) / dist(from, to), (to[1] - from[1]) / dist(from, to)];
    const [p, q] = [along(a.cut), along(b.cut)];
    if (Math.abs(p[0] * q[0] + p[1] * q[1]) < 0.7) return false;
    return !strays(a.cut, b.cut) || !strays(b.cut, a.cut);
  }
  if (a.whistle || b.whistle) return Boolean(a.whistle && b.whistle) && dist(a.whistle!, b.whistle!) < SLACK;
  if (a.place || b.place) return Boolean(a.place && b.place) && dist(a.place!, b.place!) < PLACE_SLACK;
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
