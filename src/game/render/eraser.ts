import type { DrawnShape, Game, Pose } from '../engine';
import { CRUMB_TIME, type Eraser } from '../eraser';
import { lerp, pathLength } from '../geometry';
import { DOT_R, STROKE_W } from '../stroke';
import type { Vec } from '../types';
import { COLORS, P, TAU, inkLook, type Overlay } from './theme';

/** The eraser at work: what it would take, the rubber going over it in a replay, and the crumbs it leaves. */

/** One crumb to this much line (m), but never more than this many to a shape. */
const CRUMB_GAP = 0.16;
const CRUMBS = 70;
const RUBBER = { w: 0.95, h: 0.5 };

/** A drawn shape's line where it is this frame. */
function lineOf(game: Game, d: DrawnShape, pose: Pose): Vec[] {
  const out: Vec[] = [];
  const put = (points: Vec[]) => {
    const c = Math.cos(pose.a);
    const s = Math.sin(pose.a);
    for (const [x, y] of points) out.push([pose.x + x * c - y * s, pose.y + x * s + y * c]);
  };
  if (!d.rope) {
    game.pose(d, pose);
    put(d.points);
    return out;
  }
  d.rope.links.forEach((link, i) => {
    game.pose(link, pose);
    put(i ? [link.b] : [link.a, link.b]);
  });
  return out;
}

function stroke(ctx: CanvasRenderingContext2D, line: Vec[], color: string, width: number): void {
  ctx.beginPath();
  if (line.length === 1) ctx.arc(line[0][0], line[0][1], DOT_R + (width - STROKE_W) / 2, 0, TAU);
  else line.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.fillStyle = ctx.strokeStyle = color;
  if (line.length === 1) return ctx.fill();
  ctx.lineWidth = width;
  ctx.stroke();
}

/** Which shape stands out as the one that is about to go: the one under the pointer, or the one a hint is about. */
function markedShape(game: Game, { rub, hint }: Overlay): DrawnShape | null {
  if (game.rubbing) return game.rubbing.shape;
  const shape = rub ? (rub.shape ?? game.aimRub(rub.at, rub.reach)) : null;
  const { status, eraser } = game;
  return shape ?? (hint?.rub !== undefined && eraser?.left && status === 'running' ? game.shapes[hint.rub] : null);
}

/** Under the shapes: a pale halo with a red rim around the one that would be rubbed out. */
export function paintRubMark(ctx: CanvasRenderingContext2D, game: Game, overlay: Overlay, pose: Pose): void {
  const shape = markedShape(game, overlay);
  if (!shape || shape.gone) return;
  const line = lineOf(game, shape, pose);
  stroke(ctx, line, COLORS.goal, STROKE_W + 0.34);
  stroke(ctx, line, COLORS.goalHalo, STROKE_W + 0.22);
}

/** Over the shapes: crumbs, and in a replay the rubber itself. `still` is for people who prefer less motion. */
export function paintRubbing(ctx: CanvasRenderingContext2D, game: Game, overlay: Overlay, pose: Pose): void {
  const still = overlay.clock === 0;
  if (game.eraser) for (const { shape, at } of game.eraser.rubbed) paintCrumbs(ctx, game, game.eraser, shape, at, pose, still);
  const { rubbing } = game;
  if (rubbing) {
    const line = lineOf(game, rubbing.shape, pose);
    // Back and forth, once over the whole of it.
    const [x, y] = along(line, still ? 0.5 : rubbing.done);
    paintRubber(ctx, x, y + (still ? 0 : 0.16 * Math.sin(rubbing.done * TAU * 3)));
  } else if (overlay.hint?.rub !== undefined && !overlay.rub) {
    const shape = markedShape(game, overlay);
    if (shape && !shape.gone) paintRubber(ctx, ...along(lineOf(game, shape, pose), 1));
  }
}

function along(line: Vec[], share: number): Vec {
  let left = pathLength(line) * share;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (left <= d && d > 0) return lerp(a, b, left / d);
    left -= d;
  }
  return line[line.length - 1];
}

/** A steady 0..1 for crumb i, without any state. */
const chance = (i: number, k: number) => {
  const v = Math.sin(i * 91.7 + k * 263.3) * 24634.6345;
  return v - Math.floor(v);
};

function paintCrumbs(ctx: CanvasRenderingContext2D, game: Game, { time }: Eraser, shape: DrawnShape, at: number, pose: Pose, still: boolean): void {
  const age = time - at;
  if (age >= CRUMB_TIME) return;
  const fade = 1 - age / CRUMB_TIME;
  const line = lineOf(game, shape, pose);
  // The line itself lingers as a smudge.
  ctx.globalAlpha = 0.45 * fade * fade;
  stroke(ctx, line, COLORS.goalHalo, STROKE_W * 1.25);
  const { fill, edge } = inkLook(shape.ink);
  const n = Math.min(CRUMBS, Math.max(5, Math.round(pathLength(line) / CRUMB_GAP)));
  const t = still ? 0 : age;
  ctx.globalAlpha = Math.min(1, fade * 1.8);
  for (let i = 0; i < n; i++) {
    const [x, y] = along(line, (i + 0.5) / n);
    const side = chance(i, 1) - 0.5;
    ctx.save();
    ctx.translate(x + side * (0.12 + 1.5 * t), y + (chance(i, 2) - 0.5) * 0.12 + (0.5 + chance(i, 3)) * t - 5 * t * t);
    ctx.rotate(chance(i, 4) * TAU + side * 14 * t);
    const long = 0.1 + 0.1 * chance(i, 5);
    ctx.fillStyle = edge;
    ctx.fillRect(-long / 2 - 0.02, -0.05, long + 0.04, 0.1);
    ctx.fillStyle = i % 3 ? fill : RUBBER_PINK;
    ctx.fillRect(-long / 2, -0.03, long, 0.06);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

const RUBBER_PINK = '#e98a80';

/** The rubber: pink, in a paper sleeve, held at a slant with its corner on the line at (x, y). */
function paintRubber(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const { w, h } = RUBBER;
  const body = () => {
    ctx.beginPath();
    ctx.roundRect(0, -h / 2, w, h, 0.12);
  };
  ctx.save();
  ctx.translate(x + 0.05, y - 0.07);
  ctx.rotate(0.75);
  body();
  ctx.fillStyle = COLORS.shadow;
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(x - 0.02, y);
  ctx.rotate(0.75);
  body();
  ctx.fillStyle = RUBBER_PINK;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = P.cream;
  ctx.fillRect(w * 0.42, -h, w, 2 * h);
  ctx.fillStyle = P.barn;
  ctx.fillRect(w * 0.52, -h, 0.09, 2 * h);
  ctx.restore();
  body();
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = 0.05;
  ctx.stroke();
  ctx.restore();
}
