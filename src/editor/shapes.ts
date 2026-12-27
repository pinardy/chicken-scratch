import { animalHeight, animalParts } from '../game/animals';
import { cartPlan } from '../game/carts';
import { DEG } from '../game/geometry';
import { airshipParts } from '../game/hotair';
import { scaleParts } from '../game/scales';
import { tractorHeight } from '../game/tractor';
import type { PieceDef, ShapeDef, Vec } from '../game/types';
import { foxFacing, foxParts } from '../game/yard';

/** Where pieces are and how they fit together, for picking, snapping and resizing. No physics engine needed. */

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** One solid part of a piece, in world coordinates. */
type Part = { c: Vec; r: number } | { pts: Vec[] };

const rect = (x0: number, y0: number, x1: number, y1: number): Vec[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** A mill takes up the whole circle that its sails sweep. */
type Round = Extract<ShapeDef, { kind: 'ball' | 'star' | 'mill' }>;
const isRound = (s: ShapeDef): s is Round => s.kind === 'ball' || s.kind === 'star' || s.kind === 'mill';

/** The piece's extent before it is turned. */
export function localBox(s: ShapeDef): Box {
  switch (s.kind) {
    case 'ball':
    case 'star':
      return { x0: -s.r, y0: -s.r, x1: s.r, y1: s.r };
    case 'mill':
      return { x0: -s.r, y0: -s.r, x1: s.r, y1: s.r };
    case 'box':
    case 'cart':
    case 'cup':
      return { x0: -s.w / 2, y0: -s.h / 2, x1: s.w / 2, y1: s.h / 2 };
    case 'plank':
      return { x0: -s.w / 2, y0: -s.h / 2, x1: s.w / 2, y1: s.h / 2 + (s.lip ?? 0) };
    case 'fox':
      return { x0: -s.w / 2, y0: -0.33 * s.w, x1: s.w / 2, y1: 0.33 * s.w };
    case 'goat':
    case 'crow':
    case 'pig':
    case 'dog':
    case 'sheep':
      return { x0: -s.w / 2, y0: -animalHeight(s) / 2, x1: s.w / 2, y1: animalHeight(s) / 2 };
    case 'tractor':
      return { x0: -s.w / 2, y0: -tractorHeight(s) / 2, x1: s.w / 2, y1: tractorHeight(s) / 2 };
    case 'poly': {
      const xs = s.points.map((p) => p[0]);
      const ys = s.points.map((p) => p[1]);
      return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
    }
  }
}

function localParts(def: PieceDef): Array<Vec[]> {
  const s = def.shape;
  const b = localBox(s);
  switch (s.kind) {
    case 'cup':
      return [
        rect(b.x0, b.y0, b.x1, b.y0 + s.t),
        rect(b.x0, b.y0, b.x0 + s.t, b.y1),
        rect(b.x1 - s.t, b.y0, b.x1, b.y1),
        ...(def.soars ? airshipParts(def) : []),
      ];
    case 'plank': {
      const top = s.h / 2;
      const beam = rect(b.x0, b.y0, b.x1, top);
      return s.lip ? [beam, rect(b.x0, top, b.x0 + s.h, b.y1), rect(b.x1 - s.h, top, b.x1, b.y1)] : [beam];
    }
    case 'poly':
      return [s.points];
    case 'fox':
      return foxParts(s.w, foxFacing(def));
    case 'goat':
    case 'crow':
    case 'pig':
    case 'dog':
    case 'sheep':
      return animalParts(def);
    case 'cart': {
      // Square wheels will do here.
      const { r, axles, parts } = cartPlan(s);
      return [...parts, ...axles.map(([x, y]) => rect(x - r, y - r, x + r, y + r))];
    }
    default:
      // The beam of a pair of scales and its pans are as much in the way as its post.
      return [rect(b.x0, b.y0, b.x1, b.y1), ...(def.scale ? scaleParts(def.scale).map((r) => rect(r.x0, b.y1 + r.y0, r.x1, b.y1 + r.y1)) : [])];
  }
}

/** A point of the piece's own frame, on the board. */
export function toBoard(def: PieceDef, [x, y]: Vec): Vec {
  const a = (def.angle ?? 0) * DEG;
  return [def.x + x * Math.cos(a) - y * Math.sin(a), def.y + x * Math.sin(a) + y * Math.cos(a)];
}

/** The other way round. */
export function toLocal(def: PieceDef, [x, y]: Vec): Vec {
  const a = (def.angle ?? 0) * DEG;
  const dx = x - def.x;
  const dy = y - def.y;
  return [dx * Math.cos(a) + dy * Math.sin(a), -dx * Math.sin(a) + dy * Math.cos(a)];
}

function partsOf(def: PieceDef): Part[] {
  if (isRound(def.shape)) return [{ c: [def.x, def.y], r: def.shape.r }];
  return localParts(def).map((pts) => ({ pts: pts.map((p) => toBoard(def, p)) }));
}

/** The upright box around the piece as it lies. */
export function boundsOf(def: PieceDef): Box {
  const out: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const p of partsOf(def)) {
    const box = 'r' in p ? { x0: p.c[0] - p.r, y0: p.c[1] - p.r, x1: p.c[0] + p.r, y1: p.c[1] + p.r } : hull(p.pts);
    out.x0 = Math.min(out.x0, box.x0);
    out.y0 = Math.min(out.y0, box.y0);
    out.x1 = Math.max(out.x1, box.x1);
    out.y1 = Math.max(out.y1, box.y1);
  }
  return out;
}

const hull = (pts: Vec[]): Box => ({
  x0: Math.min(...pts.map((p) => p[0])),
  y0: Math.min(...pts.map((p) => p[1])),
  x1: Math.max(...pts.map((p) => p[0])),
  y1: Math.max(...pts.map((p) => p[1])),
});

/** How far p is from the piece; 0 on it. The hollow of a basket counts as part of it, so it is easy to grab. */
export function distanceTo(def: PieceDef, p: Vec): number {
  if (isRound(def.shape)) {
    return Math.max(0, Math.hypot(p[0] - def.x, p[1] - def.y) - def.shape.r);
  }
  const b = localBox(def.shape);
  const [x, y] = toLocal(def, p);
  if (def.scale) return Math.min(...localParts(def).map((pts) => distanceToPoly(pts, [x, y])));
  if (def.soars) return Math.min(...[rect(b.x0, b.y0, b.x1, b.y1), ...airshipParts(def)].map((pts) => distanceToPoly(pts, [x, y])));
  if (def.shape.kind === 'poly') return distanceToPoly(def.shape.points, [x, y]);
  return Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - y, 0, y - b.y1));
}

function distanceToPoly(pts: Vec[], [x, y]: Vec): number {
  let near = Infinity;
  let left = 0;
  let right = 0;
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    if (ex * (y - a[1]) - ey * (x - a[0]) >= 0) left++;
    else right++;
    const t = Math.min(1, Math.max(0, ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey)));
    near = Math.min(near, Math.hypot(x - a[0] - ex * t, y - a[1] - ey * t));
  });
  return left && right ? near : 0;
}

/** Top (side 1) or bottom (side -1) of a part at x. Null where it has none. */
function edgeAt(p: Part, x: number, side: 1 | -1): number | null {
  if ('r' in p) {
    const d = p.r * p.r - (x - p.c[0]) ** 2;
    return d < 0 ? null : p.c[1] + side * Math.sqrt(d);
  }
  let best: number | null = null;
  p.pts.forEach((a, i) => {
    const b = p.pts[(i + 1) % p.pts.length];
    if (x < Math.min(a[0], b[0]) || x > Math.max(a[0], b[0])) return;
    const y = a[0] === b[0] ? side * Math.max(side * a[1], side * b[1]) : a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
    if (best === null || side * y > side * best) best = y;
  });
  return best;
}

const spanOf = (p: Part): [number, number] => {
  if ('r' in p) return [p.c[0] - p.r, p.c[0] + p.r];
  const b = hull(p.pts);
  return [b.x0, b.x1];
};

/** How far to lift `top` (or lower it, if negative) so that it just rests on `under`. */
function lift(top: Part, under: Part): number | null {
  const [a0, a1] = spanOf(top);
  const [b0, b1] = spanOf(under);
  let lo = Math.max(a0, b0);
  let hi = Math.min(a1, b1);
  if (hi - lo < 0.02) return null;
  const need = (x: number) => (edgeAt(under, x, 1) ?? -Infinity) - (edgeAt(top, x, -1) ?? Infinity);
  // Both parts are convex, so the overlap has a single peak; close in on it.
  for (let i = 0; i < 40; i++) {
    const l = lo + (hi - lo) / 3;
    const r = hi - (hi - lo) / 3;
    if (need(l) < need(r)) lo = l;
    else hi = r;
  }
  return need((lo + hi) / 2);
}

/**
 * The nearest height, within `range`, at which the piece rests on the floor or on another piece below it.
 * Null if there is nothing that close.
 */
export function restingY(def: PieceDef, others: PieceDef[], range: number): number | null {
  const mine = partsOf(def);
  let best: number | null = null;
  const floor = -boundsOf(def).y0;
  if (Math.abs(floor) <= range) best = floor;
  for (const o of others) {
    if (o.id === def.id || o.shape.kind === 'star' || o.shape.kind === 'mill') continue;
    let most: number | null = null;
    for (const a of mine) {
      for (const b of partsOf(o)) {
        const n = lift(a, b);
        // Being far inside something is not resting on it.
        if (n !== null && n <= range && n > (most ?? -Infinity)) most = n;
      }
    }
    if (most !== null && Math.abs(most) <= range && (best === null || most > best)) best = most;
  }
  return best === null ? null : def.y + best;
}
