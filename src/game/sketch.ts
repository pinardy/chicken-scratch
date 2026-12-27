import { dist, lerp, pathLength } from './geometry';
import type { InkChoice, LevelDef, Vec } from './types';

/*
 * Lines that are on a level from the start (`sketch`), as if the player had drawn them. They hang in the air until it all begins, cost no ink
 * and count as no shapes; otherwise they are drawn shapes like any other. With `held` they are nailed up: at both ends they stay put, and in
 * the middle they turn round the nail.
 */
export type SketchLine = NonNullable<LevelDef['sketch']>[number];

/** Every ink there can be on the board: what the player draws with, and what is drawn already. */
export const inksOf = (inks: readonly InkChoice[], level: LevelDef): ReadonlySet<InkChoice> => new Set([...inks, ...(level.sketch ?? []).map((s) => s.ink ?? 'normal')]);

/** Where its nails are. */
export function nailsOf({ points, held }: SketchLine): Vec[] {
  if (!held) return [];
  const ends: Vec[] = [points[0], points[points.length - 1]];
  // A dot, or a loop that is closed, has only one end.
  if (held === 'ends') return dist(ends[0], ends[1]) < 0.3 ? spread(points) : ends;
  return [along(points, 0.5)];
}

/** Two spots across from each other. */
const spread = (points: Vec[]): Vec[] => (pathLength(points) < 0.6 ? [points[0]] : [points[0], along(points, 0.5)]);

/** The spot that far along the line, from 0 to 1. */
function along(points: Vec[], share: number): Vec {
  let left = pathLength(points) * share;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const d = dist(a, b);
    if (d >= left && d > 0) return lerp(a, b, left / d);
    left -= d;
  }
  return points[points.length - 1];
}
