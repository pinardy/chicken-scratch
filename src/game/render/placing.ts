import type { Game, Pose } from '../engine';
import { STAR_R } from '../placing';
import type { Rect, Vec } from '../types';
import { disc } from './dusk';
import { COLORS, P, SH, TAU, strokeMark } from './theme';

/** How far outside the piece its arrows are, and how big (metres). */
const ARROW_OUT = 0.16;
const ARROW = 0.17;

/** Five points, one of them up. */
function starPath(ctx: CanvasRenderingContext2D, [x, y]: Vec, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const out = i % 2 ? r * 0.48 : r;
    ctx.lineTo(x + out * Math.cos(a), y + out * Math.sin(a));
  }
  ctx.closePath();
}

/** Where it can be put: laid out with straw, and stitched round like a nest that is still to be built. */
export function paintArea(ctx: CanvasRenderingContext2D, { x, y, w, h }: Rect): void {
  ctx.save();
  const r = Math.min(0.35, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = 'rgba(240, 194, 79, 0.2)';
  ctx.fill();
  ctx.setLineDash([0.26, 0.2]);
  strokeMark(ctx, 0.06, 'ink');
  ctx.restore();
}

/** The star that the third star is for: on a round of paper, so that it isn't taken for something to stand on. Once touched, only its outline is left. */
export function paintWayStar(ctx: CanvasRenderingContext2D, at: Vec, caught = false): void {
  const [x, y] = at;
  ctx.save();
  if (caught) {
    starPath(ctx, at, STAR_R * 0.8);
    ctx.setLineDash([0.09, 0.08]);
    ctx.globalAlpha = 0.7;
    strokeMark(ctx, 0.04, 'ink');
  } else {
    disc(ctx, x + SH[0], y + SH[1], STAR_R, COLORS.shadow);
    disc(ctx, x, y, STAR_R, P.creamEdge);
    disc(ctx, x, y, STAR_R - 0.04, P.cream);
    starPath(ctx, [x, y - 0.015], STAR_R * 0.78);
    ctx.lineJoin = 'round';
    ctx.fillStyle = P.straw;
    ctx.fill();
    ctx.strokeStyle = P.strawDeep;
    ctx.lineWidth = 0.045;
    ctx.stroke();
  }
  ctx.restore();
}

/** Until it all starts: the area, and arrows around the piece that say it can be moved. And the star for as long as it hangs there. */
export function paintPlacing(ctx: CanvasRenderingContext2D, game: Game, pose: Pose): void {
  const { placing, status } = game;
  if (!placing) return;
  if (placing.star) paintWayStar(ctx, placing.star, placing.caught);
  if (status !== 'ready') return;
  paintArea(ctx, placing.area);
  const { x, y } = game.pose(placing.piece, pose);
  const { left, right, up, down } = placing.extent;
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  if (placing.held) {
    ctx.beginPath();
    ctx.ellipse(x + (right - left) / 2, y + (up - down) / 2, (left + right) / 2 + ARROW_OUT, (up + down) / 2 + ARROW_OUT, 0, 0, TAU);
    strokeMark(ctx, 0.07, 'ink');
  } else {
    const out = ARROW_OUT;
    for (const [px, py, dx, dy] of [[x - left - out, y, -1, 0], [x + right + out, y, 1, 0], [x, y + up + out, 0, 1], [x, y - down - out, 0, -1]]) {
      ctx.beginPath();
      ctx.moveTo(px - dy * ARROW, py + dx * ARROW);
      ctx.lineTo(px + dx * ARROW, py + dy * ARROW);
      ctx.lineTo(px + dy * ARROW, py - dx * ARROW);
      strokeMark(ctx, 0.075, 'ink');
    }
  }
  ctx.restore();
}

/** Where the known solution puts it: a dashed ring, a bit larger than the piece is. */
export function paintPlaceHint(ctx: CanvasRenderingContext2D, { placing, status }: Game, at: Vec): void {
  if (status !== 'ready') return;
  const e = placing?.extent;
  ctx.save();
  ctx.beginPath();
  ctx.arc(at[0], at[1], (e ? Math.max(e.left, e.right, e.up, e.down) : 0.45) + 0.1, 0, TAU);
  ctx.setLineDash([0.2, 0.16]);
  strokeMark(ctx, 0.08);
  ctx.setLineDash([]);
  // And its middle, which can be seen while there is nothing in it.
  ctx.beginPath();
  ctx.moveTo(at[0] - 0.12, at[1]);
  ctx.lineTo(at[0] + 0.12, at[1]);
  ctx.moveTo(at[0], at[1] - 0.12);
  ctx.lineTo(at[0], at[1] + 0.12);
  strokeMark(ctx, 0.05);
  ctx.restore();
}
