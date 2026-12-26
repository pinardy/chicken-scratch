import { DEG, dist, lerp } from './geometry';
import { BOARD_W, type Vec } from './types';

/**
 * How a vine finds its way, one short stretch at a time. The same board always gives the same way. The rules are at the top of vines.ts;
 * here is what they come down to at the tip:
 *  1. Along what it holds on to, if that leads up.
 *  2. Else across to anything it can hold on to that is within REACH above it.
 *  3. Else along what it holds on to, if that is level. On top of something only if that leads to something higher.
 *  4. Else straight up by itself, for as long as it can stand.
 */

/** Half as thick as a vine is (m). */
export const STEM = 0.09;
/** It grows by this much at a time (m). */
export const STRIDE = 0.2;
/** How far a vine gets by itself since it last held on to something (m). */
export const REACH = 1;
/** What is this close to the middle of the stem (m), it holds on to. */
export const GRIP = 0.32;
/** How far from what it holds on to the middle of the stem runs. Not right up against it, or the two would push at each other. */
const HUG = STEM + 0.03;
/** Steeper than this and it goes up, and flatter than that and it doesn't go down. Both are sines. */
const RISES = 0.05;
const DROPS = -0.35;
/** The sharpest turn it makes in one stretch. */
const TURN = 110;
/** It doesn't come back closer than this to where it has been (m), and still less by crawling back along the other side of a line. */
const APART = 0.2;
const BACK = 0.55;
/** How many stretches it takes to be out of its own way. */
const FRESH = 4;
/** What it has just let go of is out of the question this close to where it did (m). */
const LET_GO = 0.35;
/** How far ahead it looks for the shorter way (stretches), and how much higher that has to lead (m). */
const SCOUT = 45;
const HIGHER = 0.35;
const NOWHERE = 1000;

/** Something solid, as a convex outline or a line or a point, with a skin of `r` metres. */
export interface Solid {
  pts: Vec[];
  r: number;
  /** What is all around it, skin included: from left to right and from bottom to top. */
  box: [number, number, number, number];
  /** Whether a vine can hold on to it. */
  hold: boolean;
  /** Its own pot, which is in the way of everything but its foot. */
  pot?: boolean;
  /** Only passing by. It waits for that rather than go another way. */
  passing?: boolean;
}

export interface Yardstick {
  /** Everything solid that comes within `reach` of a spot. */
  near(at: Vec, reach: number): Solid[];
  /** Which way is up: 1, or -1 for one that was planted upside down. */
  up: 1 | -1;
  /** How high the board is. */
  height: number;
}

export interface Tip {
  at: Vec;
  /** Which way it was going last. */
  dir: Vec;
  /** How far it has come since it last held on to something. */
  loose: number;
  /** Where it let go of that. */
  left: Vec | null;
}

export function solid(pts: Vec[], r: number, hold: boolean, pot = false, passing = false): Solid {
  const [xs, ys] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
  return { pts, r, box: [Math.min(...xs) - r, Math.max(...xs) + r, Math.min(...ys) - r, Math.max(...ys) + r], hold, pot, passing };
}

/** It is at least this far off, which is quicker to tell than how far exactly. */
export const offFrom = ([x, y]: Vec, { box: [l, r, b, t] }: Solid): number => Math.max(l - x, x - r, b - y, y - t);

interface Near {
  d: number;
  at: Vec;
  /** From there to the spot that was asked about. */
  away: Vec;
}

/** The next stretch. Null if there is none. `stem` is all of the way so far, the tip included. */
export function climb(yard: Yardstick, tip: Tip, stem: readonly Vec[], scouting = true): Tip | null {
  const { up } = yard;
  const p = tip.at;
  const solids = yard.near(p, REACH + GRIP);
  const holds = solids.filter((s) => s.hold);
  const grip = (q: Vec): Near | null => nearest(q, holds, tip.left);
  const free = (q: Vec) => isFree(yard, p, q, solids, stem);

  const ways: Tip[] = [];
  const rising: Tip[] = [];
  const rise = (t: Tip) => t.dir[1] * up;
  const here = grip(p);
  // Within its grip, but not at it yet: that comes first, or it would go up past the end of a line.
  if (here && here.d <= GRIP && here.d > HUG + 0.06 && here.away[1] * up < -DROPS) {
    const dir: Vec = [-here.away[0], -here.away[1]];
    const at = plus(p, dir, here.d - HUG);
    if (between(dir, tip.dir) <= TURN && free(at)) return { at, dir, loose: 0, left: null };
  }
  // In a corner it is at two things at once, and may go along either.
  for (const { d, at, away } of holds.map((s) => gapTo(p, s))) {
    if (d > GRIP || (tip.left && dist(at, tip.left) < LET_GO)) continue;
    for (const side of [1, -1]) {
      const along: Vec = [away[1] * side, -away[0] * side];
      // Into a corner it bends away from the one side and goes on along the other.
      for (let bend = 0; bend <= 100; bend += 20) {
        const dir = turned(along, bend * side);
        // That is for corners, not for turning back.
        if (between(dir, tip.dir) > TURN) break;
        const q = hugged(plus(p, dir, STRIDE), grip);
        if (!q || dist(p, q) < STRIDE * 0.4 || !free(q)) continue;
        const way: Tip = { at: q, dir: unit(p, q), loose: 0, left: null };
        ways.push(way);
        // Only closing up to something is not going up.
        if (rise(way) > RISES && dir[1] * up > RISES) rising.push(way);
        break;
      }
    }
  }
  const onward = (t: Tip) => t.dir[0] * tip.dir[0] + t.dir[1] * tip.dir[1];
  const better = (score: (t: Tip) => number) => (a: Tip, b: Tip) => (score(b) > score(a) + 1e-6 ? b : a);

  if (rising.length) return rising.reduce(better((t) => rise(t) + 0.3 * onward(t)));

  const left = here && here.d <= GRIP ? p : tip.left;
  const loose = here && here.d <= GRIP ? 0 : tip.loose;
  const go = (dir: Vec, far = STRIDE): Tip | null => {
    const q = plus(p, dir, far);
    return free(q) ? { at: q, dir, loose: loose + far, left } : null;
  };
  const target = reachFor(yard, tip, solids, holds, Boolean(here && here.d <= GRIP), REACH - loose);
  const across = target && go(target);
  if (across) return across;
  if (target && isFree(yard, p, plus(p, target, STRIDE), solids.filter((s) => !s.passing), stem)) return null;

  const level = ways.filter((t) => rise(t) >= DROPS && !stem.slice(0, -FRESH).some((s) => dist(s, t.at) < BACK));
  // Once it is up on something it doesn't walk about there, unless that leads to more.
  if (scouting && level.length && here && here.away[1] * up > 0.5 && tip.dir[1] * up > RISES) {
    const upright = go([0, up]);
    if (upright && level.every((t) => onwards(yard, t, stem) >= NOWHERE)) return upright;
  }
  const [toRight, toLeft] = [level.reduce<Tip | null>((a, t) => (t.dir[0] > (a?.dir[0] ?? 0) ? t : a), null), level.reduce<Tip | null>((a, t) => (t.dir[0] < (a?.dir[0] ?? 0) ? t : a), null)];
  if (toRight && toLeft && Math.abs(onward(toRight)) < 0.5 && Math.abs(onward(toLeft)) < 0.5) return scouting ? shorter(yard, [toRight, toLeft], stem) : toRight;
  if (level.length) return level.reduce(better(onward));

  if (loose + STRIDE > REACH + 1e-6) return null;
  // Bending round to it by and by.
  const off = signed(tip.dir, [0, up]);
  const upward = turned(tip.dir, Math.max(-50, Math.min(50, off)));
  for (const lean of [0, 20, -20, 40, -40, 60, -60]) {
    const next = go(turned(upward, lean));
    if (next) return next;
  }
  return null;
}

/** Of two level ways, the one that is sooner at a place where it goes up again. If neither is, the longer one. */
function shorter(yard: Yardstick, ways: Tip[], stem: readonly Vec[]): Tip {
  const [a, b] = ways.map((way) => onwards(yard, way, stem));
  if (Math.abs(a - b) > 1) return a < b ? ways[0] : ways[1];
  return ways[0].dir[0] > ways[1].dir[0] ? ways[0] : ways[1];
}

/** How many stretches it is this way to where it goes up again, holding on. More than NOWHERE if it only gets to where it has to let go. */
function onwards(yard: Yardstick, start: Tip, stem: readonly Vec[]): number {
  let t: Tip = start;
  let reached = 0;
  const trail = [...stem, t.at];
  for (let i = 0; i < SCOUT; i++) {
    const next = climb(yard, t, trail, false);
    if (!next) return reached || 3 * NOWHERE - i;
    trail.push((t = next).at);
    if ((t.at[1] - start.at[1]) * yard.up <= HIGHER) continue;
    // Only just off the end of something still counts.
    if (t.loose <= STRIDE + 1e-6) return i;
    reached ||= NOWHERE + i;
  }
  return reached || 2 * NOWHERE;
}

/** Which way to go for something to hold on to that isn't too far off: as steeply as can be. */
function reachFor(yard: Yardstick, tip: Tip, solids: Solid[], holds: Solid[], holding: boolean, far: number): Vec | null {
  if (!holds.length) return null;
  const side = tip.dir[0] < -0.1 ? 1 : -1;
  for (const lean of [0, 15, -15, 30, -30, 45, -45, 60, -60, 75, -75]) {
    const dir = turned([0, yard.up], lean * side);
    if (between(dir, tip.dir) > TURN) continue;
    // First it has to get away from what it is holding.
    let off = !holding && !tip.left;
    for (let s = 0.06; s <= far + 1e-6; s += 0.06) {
      const x = plus(tip.at, dir, s);
      const hold = nearest(x, holds, null);
      if (!off) off = !hold || hold.d > GRIP;
      else if (hold && hold.d < HUG + 0.05) return dir;
      if (solids.some((q) => !q.pot && !q.passing && offFrom(x, q) < STEM && gapTo(x, q).d < STEM)) break;
    }
  }
  return null;
}

/** Close up against what it holds there. Null if there is nothing. */
function hugged(q: Vec, grip: (q: Vec) => Near | null): Vec | null {
  const h = grip(q);
  if (!h || h.d > GRIP) return null;
  const by = Math.max(-0.12, Math.min(0.12, HUG - h.d));
  return plus(q, h.away, by);
}

function isFree({ height }: Yardstick, p: Vec, q: Vec, solids: Solid[], stem: readonly Vec[]): boolean {
  if (q[0] < STEM || q[0] > BOARD_W - STEM || q[1] < STEM || q[1] > height - STEM) return false;
  for (let i = 0; i < stem.length - FRESH; i++) if (dist(stem[i], q) < APART) return false;
  return isClear(p, q, solids.filter((s) => !s.pot || stem.length > 2));
}

/** Whether there is room for a stretch of vine from p to q. What is right at p doesn't count: it is there already. */
export const isClear = (p: Vec, q: Vec, solids: Solid[]): boolean => [0.4, 0.7, 1].every((t) => solids.every((s) => offFrom(lerp(p, q, t), s) >= STEM || gapTo(lerp(p, q, t), s).d >= STEM - 0.012));

function nearest(p: Vec, solids: Solid[], left: Vec | null): Near | null {
  let best: Near | null = null;
  for (const s of solids) {
    if (best && offFrom(p, s) > best.d) continue;
    const n = gapTo(p, s);
    if ((!best || n.d < best.d) && !(left && dist(n.at, left) < LET_GO)) best = n;
  }
  return best;
}

/** How far it is from a spot to the edge of something. Less than nothing inside of it. */
export function gapTo([x, y]: Vec, { pts, r }: Solid): Near {
  let best = Infinity;
  let at: Vec = pts[0];
  let inside = pts.length > 2;
  for (let i = pts.length > 2 ? 0 : 1; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const [ax, ay, bx, by] = pts.length > 2 ? [a[0], a[1], b[0], b[1]] : [pts[0][0], pts[0][1], a[0], a[1]];
    const [dx, dy] = [bx - ax, by - ay];
    if (inside && dx * (y - ay) - dy * (x - ax) < 0) inside = false;
    const l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)) : 0;
    const [cx, cy] = [ax + dx * t, ay + dy * t];
    const d2 = (x - cx) ** 2 + (y - cy) ** 2;
    if (d2 < best) [best, at] = [d2, [cx, cy]];
  }
  if (pts.length === 1) best = (x - at[0]) ** 2 + (y - at[1]) ** 2;
  const d = Math.sqrt(best);
  const sign = inside ? -1 : 1;
  const away: Vec = d > 1e-9 ? [(sign * (x - at[0])) / d, (sign * (y - at[1])) / d] : [0, 1];
  return { d: sign * d - r, at: [at[0] + away[0] * r, at[1] + away[1] * r], away };
}

// ------------------------------------------------------------------ helpers

const plus = ([x, y]: Vec, d: Vec, by: number): Vec => [x + d[0] * by, y + d[1] * by];

function unit(a: Vec, b: Vec): Vec {
  const d = dist(a, b) || 1;
  return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
}

function turned([x, y]: Vec, degrees: number): Vec {
  const c = Math.cos(degrees * DEG);
  const s = Math.sin(degrees * DEG);
  return [x * c - y * s, x * s + y * c];
}

/** From one direction round to the other, in degrees, counter-clockwise if above 0. */
const signed = (a: Vec, b: Vec): number => Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]) / DEG;
const between = (a: Vec, b: Vec): number => Math.abs(signed(a, b));
