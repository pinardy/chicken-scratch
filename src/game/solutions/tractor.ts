import type { Vec } from '../types';
import { loop, type ScriptedShape } from './shapes';

/**
 * A wheel as a hand draws it where the ground is in the way: up from the ground on one side of the axle, over it, and down on the other.
 * The ground is at `low`, and an axle is 0.18 m above it when the tractor lies on its belly.
 */
export function wheel(cx: number, r: number, low = 0, cy = low + 0.18, n = 12): Vec[] {
  const from = Math.asin(Math.max(-1, Math.min(1, (low + 0.2 - cy) / r)));
  const pts: Vec[] = [];
  for (let i = 0; i <= n; i++) {
    const a = Math.PI - from - ((Math.PI - 2 * from) * i) / n;
    pts.push([Number((cx + Math.cos(a) * r).toFixed(2)), Number((cy + Math.sin(a) * r).toFixed(2))]);
  }
  return pts;
}

/** From the front board of the trailer to the tailboard of the tractor, with a bit of slack. */
export const hitch: ScriptedShape = { at: 0, ink: 'rope', points: [[2.3, 0.5], [2.85, 0.8], [3.4, 0.75]] };

export const TRACTOR_SOLUTIONS: Record<string, ScriptedShape[]> = {
  'tractor-first': [
    { at: 0, points: wheel(1.16, 0.5) },
    { at: 0.8, points: wheel(2.84, 0.5) },
  ],
  'tractor-step': [
    { at: 0, points: wheel(1.06, 0.6) },
    { at: 0.8, points: wheel(2.74, 0.6) },
  ],
  'tractor-beam': [
    { at: 0, points: wheel(1.06, 0.34) },
    { at: 0.8, points: wheel(2.74, 0.34) },
  ],
  'tractor-both': [
    { at: 0, points: wheel(0.86, 0.4) },
    { at: 0.9, points: wheel(2.54, 0.85) },
  ],
  'tractor-tow': [
    hitch,
    { at: 0.9, ink: 'normal', points: wheel(0.7, 0.45, 0, 0.15) },
    { at: 1.8, points: wheel(2.1, 0.45, 0, 0.15) },
    { at: 2.8, points: wheel(3.66, 0.5, 0.2) },
    { at: 3.7, points: wheel(5.34, 0.5, 0.2) },
  ],
  'tractor-boss': [
    { at: 0, points: loop(6.2, 5.6, 0.6) },
    { ...hitch, at: 0.9 },
    { at: 1.8, ink: 'normal', points: wheel(0.7, 0.34, 0, 0.15) },
    { at: 2.7, points: wheel(2.1, 0.34, 0, 0.15) },
    { at: 5, points: wheel(3.66, 0.45, 0.2) },
    { at: 5.9, points: wheel(5.34, 0.45, 0.2) },
  ],
};
