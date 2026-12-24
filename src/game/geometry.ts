import { BOARD_H, BOARD_W, type Rect, type Vec } from './types';

/** How sharply the line bends at b, in radians (0 = straight on). */
export function turnAngle(a: Vec, b: Vec, c: Vec): number {
  const d = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]);
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
}

/** Keep a point at least `margin` inside the board. */
export function clampToBoard(p: Vec, margin: number): Vec {
  return [
    Math.min(BOARD_W - margin, Math.max(margin, p[0])),
    Math.min(BOARD_H - margin, Math.max(margin, p[1])),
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
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return dist(p, [a[0] + dx * t, a[1] + dy * t]);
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
