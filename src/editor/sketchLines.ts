import { clampToBoard, dist, pathLength, simplify } from '../game/geometry';
import type { SketchLine } from '../game/sketch';
import { BOARD_H, BOARD_W, type LevelDef, type Vec } from '../game/types';
import { MOST } from './limits';

/** Building with lines that are on the board from the start (`sketch` in a level). */

/** A line with no more points than this has a knob on each of them. One drawn by hand has far too many. */
export const FEW = 6;

const round = (v: number) => Math.round(v * 100) / 100;

export const setSketch = (level: LevelDef, i: number, line: SketchLine): LevelDef => ({ ...level, sketch: level.sketch!.map((s, k) => (k === i ? line : s)) });

export const addSketch = (level: LevelDef, line: SketchLine): LevelDef => ({ ...level, sketch: [...(level.sketch ?? []), line] });

export function removeSketch(level: LevelDef, i: number): LevelDef {
  const { sketch, ...rest } = level;
  const left = sketch!.filter((_, k) => k !== i);
  return left.length ? { ...rest, sketch: left } : rest;
}

/** A new one: a level line in the air, clear of the ones there are. */
export function newLine(level: LevelDef): SketchLine {
  const y = 6 + ((level.sketch?.length ?? 0) % 4) * 1.5;
  return { points: [[3.5, y], [6.5, y]] };
}

/** The box around it. */
export function boxOf({ points }: SketchLine): { x0: number; y0: number; x1: number; y1: number } {
  const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}

/** All of it moved so that the lower left corner of its box is there, as far as the board goes. */
export function moveLine(line: SketchLine, x: number, y: number): SketchLine {
  const { x0, y0, x1, y1 } = boxOf(line);
  const dx = Math.min(BOARD_W - x1, Math.max(-x0, x - x0));
  const dy = Math.min(BOARD_H - y1, Math.max(-y0, y - y0));
  return { ...line, points: line.points.map(([px, py]): Vec => [round(px + dx), round(py + dy)]) };
}

export const movePoint = (line: SketchLine, i: number, p: Vec): SketchLine => {
  const [x, y] = clampToBoard(p, 0, BOARD_H);
  return { ...line, points: line.points.map((q, k): Vec => (k === i ? [round(x), round(y)] : q)) };
};

/** What was drawn by hand, in no more points than a level may have. A tap is a dot. */
export function byHand(raw: Vec[]): Vec[] {
  const on = raw.map((p) => clampToBoard(p, 0, BOARD_H));
  if (pathLength(on) < 0.2) return [[round(on[0][0]), round(on[0][1])]];
  let points = simplify(on, 0.03);
  for (let slack = 0.05; points.length > MOST.sketchPoints; slack *= 1.4) points = simplify(on, slack);
  return points.map(([x, y]): Vec => [round(x), round(y)]);
}

/** How far p is from the line. */
export function offLine({ points }: SketchLine, p: Vec): number {
  let best = dist(p, points[0]);
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const l = dist(a, b) ** 2;
    const t = l ? Math.min(1, Math.max(0, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l)) : 0;
    best = Math.min(best, dist(p, [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]));
  }
  return best;
}
