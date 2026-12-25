import { BOARD_W, type Rect, type Vec } from './types';

/** One degree, in radians. */
export const DEG = Math.PI / 180;

/** How sharply the line bends at b, in radians (0 = straight on). */
export function turnAngle(a: Vec, b: Vec, c: Vec): number {
  const d = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]);
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
}

/** Keep a point at least `margin` inside a board of that height. */
export function clampToBoard(p: Vec, margin: number, height: number): Vec {
  return [
    Math.min(BOARD_W - margin, Math.max(margin, p[0])),
    Math.min(height - margin, Math.max(margin, p[1])),
  ];
}

export function dist(a: Vec, b: Vec): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

export function lerp(a: Vec, b: Vec, t: number): Vec {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

export function pathLength(p: Vec[]): number {
  let n = 0;
  for (let i = 1; i < p.length; i++) n += dist(p[i - 1], p[i]);
  return n;
}

export function centroid(p: Vec[]): Vec {
  let x = 0;
  let y = 0;
  for (const q of p) {
    x += q[0];
    y += q[1];
  }
  return [x / p.length, y / p.length];
}

/** Ramer-Douglas-Peucker: drop points that don't change the line's shape by more than eps. */
export function simplify(p: Vec[], eps: number): Vec[] {
  if (p.length < 3) return p.slice();
  const keep = new Uint8Array(p.length);
  keep[0] = keep[p.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, p.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop()!;
    let worst = 0;
    let at = -1;
    for (let k = i + 1; k < j; k++) {
      const d = pointToSegment(p[k], p[i], p[j]);
      if (d > worst) {
        worst = d;
        at = k;
      }
    }
    if (at >= 0 && worst > eps) {
      keep[at] = 1;
      stack.push([i, at], [at, j]);
    }
  }
  return p.filter((_, i) => keep[i]);
}

function pointToSegment(p: Vec, a: Vec, b: Vec): number {
  return dist(p, nearestOnSegment(p, a, b));
}

function nearestOnSegment(p: Vec, a: Vec, b: Vec): Vec {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return a;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return [a[0] + dx * t, a[1] + dy * t];
}

/** The point on a polyline (or single dot) closest to p. */
export function nearestOnPath(p: Vec, path: Vec[]): Vec {
  let best = path[0];
  for (let i = 1; i < path.length; i++) {
    const q = nearestOnSegment(p, path[i - 1], path[i]);
    if (dist(p, q) < dist(p, best)) best = q;
  }
  return best;
}

export function segmentHitsRect(a: Vec, b: Vec, r: Rect): boolean {
  // Liang-Barsky clip of the segment against the rectangle.
  let t0 = 0;
  let t1 = 1;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const edges: Array<[number, number]> = [
    [-dx, a[0] - r.x],
    [dx, r.x + r.w - a[0]],
    [-dy, a[1] - r.y],
    [dy, r.y + r.h - a[1]],
  ];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false;
      continue;
    }
    const t = q / p;
    if (p < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }
  }
  return true;
}
