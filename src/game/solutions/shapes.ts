import type { InkChoice, Vec } from '../types';

/** One scripted shape: drawn when the simulation clock reaches `at` seconds. */
export interface ScriptedShape {
  at: number;
  points: Vec[];
  /** On levels with checkpoints: it goes in once this many flags are up, and `at` counts from then. */
  flag?: number;
  /** On levels with a choice of inks: the one to pick first. Left out, the pick stays as it was. */
  ink?: InkChoice;
  /** On pin levels: where to tap, right after the shape is drawn. */
  pins?: Vec[];
  /** On levels with an eraser: this shape is rubbed out again when the clock reaches so many seconds. */
  rub?: number;
}

/** A zig-zag column: a compact way to draw a lot of ink (= a lot of weight). */
export function zigzag(x0: number, x1: number, y0: number, y1: number, rows: number): Vec[] {
  const pts: Vec[] = [];
  for (let i = 0; i <= rows; i++) {
    pts.push([i % 2 === 0 ? x0 : x1, y0 + ((y1 - y0) * i) / rows]);
  }
  return pts;
}

export function loop(cx: number, cy: number, r: number, n = 14): Vec[] {
  const pts: Vec[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}
