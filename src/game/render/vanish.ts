import type { DrawnShape, Game, Pose } from '../engine';
import { dist, lerp, pathLength } from '../geometry';
import { DOT_R, STROKE_W } from '../stroke';
import type { Vec } from '../types';
import { LASTS, LAST_CALL, POOF_TIME } from '../vanish';
import { COLORS, INK_INSET, INK_LOOKS, TAU } from './theme';

/**
 * How long a line in vanishing ink has left. Its outline stays whole for as long as it is solid, and the ink in it
 * runs out: evenly all along the line, into dashes that get shorter and shorter, down to dots. In the last second it
 * pales as well. It goes in steps, so that a line has to be painted again only now and then.
 */

type Ctx = CanvasRenderingContext2D;

/** How long each step takes (s), and how long in the last second. */
const STEP = 0.5;
const LAST_STEP = 0.25;
const BEFORE = Math.round((LASTS - LAST_CALL) / STEP);
/** From one dash to the next, more or less (m). */
const GAP = 0.42;
const { edge, fill } = INK_LOOKS.vanish;

/** Which step a line has got to. 0 is brand new. */
export function stageOf(game: Game, shape: DrawnShape): number {
  const left = game.vanish?.left(shape) ?? Infinity;
  if (left === Infinity) return 0;
  return left > LAST_CALL ? Math.max(0, Math.floor((LASTS - left) / STEP)) : BEFORE + Math.min(3, Math.floor((LAST_CALL - left) / LAST_STEP));
}

/** What all of them look like by now. When this changes there is something to paint. */
export function stagesOf(game: Game): string {
  return game.vanish ? game.drawn.map((d) => (d.goes === undefined || d.gone ? '' : stageOf(game, d))).join() : '';
}

/** A line that has begun to run out, in its own frame. `still` is for people who prefer less motion: it doesn't blink. */
export function paintFading(ctx: Ctx, points: Vec[], stage: number, still: boolean, wide = STROKE_W, dot = DOT_R): void {
  const last = stage >= BEFORE;
  const left = last ? LAST_CALL - (stage - BEFORE) * LAST_STEP : LASTS - stage * STEP;
  const share = left / LASTS;
  const pale = last && (still || (stage - BEFORE) % 2 === 0);
  if (points.length === 1) return paintDot(ctx, points[0], share, pale, dot);
  const line = (color: string, width: number) => {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  ctx.lineCap = ctx.lineJoin = 'round';
  line(edge, wide);
  if (pale) line(COLORS.ink, wide - INK_INSET);
  const long = pathLength(points);
  const n = Math.max(1, Math.round(long / GAP));
  // Never less than a dot, so that there is something in it until the end.
  const dash = Math.max(0.05, (long / n) * share);
  ctx.lineCap = 'butt';
  ctx.setLineDash([dash, long / n - dash]);
  // Half a gap at either end, so that both ends of the line look alike.
  ctx.lineDashOffset = -(long / n - dash) / 2;
  line(fill, wide - INK_INSET);
  ctx.setLineDash([]);
}

/** A dot has no length to run out along, so it goes round like a clock. */
function paintDot(ctx: Ctx, [x, y]: Vec, share: number, pale: boolean, dot = DOT_R): void {
  const r = dot - INK_INSET / 2;
  const disc = (color: string, size: number) => {
    ctx.beginPath();
    ctx.arc(x, y, size, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
  };
  disc(edge, dot);
  if (pale) disc(COLORS.ink, r);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, r, TAU / 4, TAU / 4 + share * TAU);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Where a line was, a row of little puffs that drift apart. `still` keeps them where they are. */
export function paintPoofs(ctx: Ctx, game: Game, pose: Pose, still: boolean): void {
  if (!game.vanish) return;
  for (const { shape, at } of game.vanish.poofs) {
    const age = (game.vanish.time - at) / POOF_TIME;
    if (age < 0 || age >= 1) continue;
    const p = game.pose(shape, pose);
    const t = still ? 0.4 : age;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    const [dx, dy] = [Math.sin(p.a) * 0.3 * t, Math.cos(p.a) * 0.3 * t];
    along(shape.points, 0.3).forEach(([x, y], i) => {
      const out = 0.1 * t * (i % 2 ? 1 : -1);
      ctx.beginPath();
      ctx.arc(x + dx + out, y + dy + out, 0.07 + (0.08 + 0.04 * (i % 3)) * t, 0, TAU);
      ctx.globalAlpha = 0.85 * (1 - age);
      ctx.fillStyle = i % 2 ? COLORS.ink : fill;
      ctx.fill();
    });
    ctx.restore();
  }
}

/** Points on a line, about this far apart. */
function along(points: Vec[], gap: number): Vec[] {
  return points.flatMap((p, i) => {
    if (i === 0) return [p];
    const n = Math.max(1, Math.round(dist(points[i - 1], p) / gap));
    return Array.from({ length: n }, (_, k) => lerp(points[i - 1], p, (k + 1) / n));
  });
}
