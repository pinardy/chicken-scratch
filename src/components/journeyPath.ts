/*
 * Where the stops of one leg are, and the road between them. Across they are in percent of the width and down in pixels, so
 * that the stylesheet can do the rest at any size.
 */

export interface Spot {
  x: number;
  y: number;
}

/** From one row of stops to the next. */
const ROW = 154;
/** From the top to the middle of the first row, and from the middle of the boss to the bottom. */
const TOP = 74;
const BOTTOM = 118;
/** How far stops are off the middle of their row, up and down by turns: it is a country road. */
const SWAY = 11;

/** Rows as even as they can be, so that none has a single stop. */
function rowsOf(count: number, across: number): number[] {
  const rows = Math.ceil(count / across);
  return Array.from({ length: rows }, (_, r) => Math.floor(count / rows) + (r < count % rows ? 1 : 0));
}

/** A curve through all of them, as one piece of an SVG path from each to the next (Catmull-Rom). */
function curves(points: Spot[]): string[] {
  return points.slice(1).map((to, i) => {
    const from = points[i];
    const before = points[i - 1] ?? from;
    const after = points[i + 2] ?? to;
    const n = (v: number) => Math.round(v * 10) / 10;
    return `C${n(from.x + (to.x - before.x) / 6)} ${n(from.y + (to.y - before.y) / 6)} ${n(to.x - (after.x - from.x) / 6)} ${n(to.y - (after.y - from.y) / 6)} ${n(to.x)} ${n(to.y)}`;
  });
}

export interface Road {
  spots: Spot[];
  height: number;
  /** The road all the way down, from the middle of the top edge to the middle of the bottom one. */
  whole: string;
  /** The way to each stop from the one before it. */
  legs: string[];
}

/** To and fro, so many stops across, and then the boss in a row to himself. */
export function layRoad(stops: number, across: number): Road {
  const spots: Spot[] = [];
  const rows = rowsOf(stops - 1, across);
  rows.forEach((wide, r) => {
    for (let i = 0; i < wide; i++) {
      const x = ((i + 0.5) / wide) * 100;
      spots.push({ x: r % 2 ? 100 - x : x, y: TOP + r * ROW + (spots.length % 2 ? SWAY : -SWAY) });
    }
  });
  spots.push({ x: 50, y: TOP + rows.length * ROW });
  const height = spots.at(-1)!.y + BOTTOM;

  // At the end of a row the road swings out to the side before it comes back.
  // It starts under the sign, out of sight.
  const points: Spot[] = [{ x: 50, y: -40 }, { x: 47, y: 14 }];
  /** Where in `points` each stop is. */
  const at: number[] = [];
  let left = 0;
  let row = 0;
  spots.forEach((spot, i) => {
    if (left === 0 && i > 0) {
      const from = spots[i - 1];
      const side = from.x > 50 ? 1 : -1;
      const last = i === spots.length - 1;
      points.push({ x: last ? from.x + side * 6 : 50 + side * 46, y: (from.y + spot.y) / 2 - (last ? 22 : 0) });
    }
    if (left === 0) left = rows[row++] ?? 1;
    left--;
    at.push(points.push(spot) - 1);
  });
  points.push({ x: 50, y: height });

  const pieces = curves(points);
  const from = (i: number) => `M${points[i].x} ${points[i].y}`;
  return {
    spots,
    height,
    whole: from(0) + pieces.join(''),
    legs: at.map((to, i) => {
      const start = i ? at[i - 1] : 0;
      return from(start) + pieces.slice(start, to).join('');
    }),
  };
}
