import type { Game } from '../engine';
import { isRope } from '../inks';
import { across, reflect } from '../mirror';
import { DOT_R, HALF, STROKE_W } from '../stroke';
import { stampLine, type StampPose } from '../stamps';
import type { InkChoice, Vec } from '../types';
import { paintWetSpots } from './honey';
import { paintWetKnots } from './rope';
import { paintHeldGlider } from './glider';
import { COLORS, INK_INSET, P, SH_HELD, TAU, inkLook } from './theme';

/** A ready-made shape held over the board: not in it yet. */
export interface HeldStamp extends StampPose {
  ink: InkChoice;
  /** Whether there is room for it there. */
  fits: boolean;
  /** Where the knob to turn it by is, if it has one. */
  knob?: Vec;
}

const KNOB_R = 0.3;

/**
 * Held over the board, so its shadow falls further away and a dashed line runs around it. Where it doesn't fit it is hollow, with a cross
 * over it.
 */
export function paintHeldStamp(ctx: CanvasRenderingContext2D, game: Game, held: HeldStamp): void {
  ctx.save();
  if (held.knob) paintKnob(ctx, held.at, held.knob);
  const line = stampLine(held);
  if (game.mirror) {
    ctx.save();
    ctx.globalAlpha = 0.6;
    game.mirror.forTwin(() => paintHeld(ctx, game, held, reflect(line), across(held.at)));
    ctx.restore();
  }
  paintHeld(ctx, game, held, line, held.at);
  ctx.restore();
}

function paintHeld(ctx: CanvasRenderingContext2D, game: Game, { ink, fits }: HeldStamp, line: Vec[], at: Vec): void {
  const { edge, fill, shine } = inkLook(ink);
  if (fits) {
    ctx.save();
    ctx.translate(...SH_HELD);
    stroke(ctx, line, 'rgba(43, 26, 18, 0.28)', STROKE_W);
    ctx.restore();
    // The gap between the two keeps the outline apart from the shape on any part of the backdrop.
    stroke(ctx, line, 'rgba(43, 26, 18, 0.55)', STROKE_W + 0.26);
    stroke(ctx, line, COLORS.mark, STROKE_W + 0.18);
    stroke(ctx, line, edge, STROKE_W);
    stroke(ctx, line, fill, STROKE_W - INK_INSET);
    if (shine && line.length > 1) {
      ctx.setLineDash(shine.dash);
      stroke(ctx, line, shine.color, shine.width);
      ctx.setLineDash([]);
    }
    // What it would stick or be tied to.
    if (game.honey) paintWetSpots(ctx, game.honey.preview(line, line.length > 1 ? HALF : DOT_R, ink), ink === 'honey' ? line : []);
    if (game.ropes && isRope(ink)) paintWetKnots(ctx, line, game.ropes.preview(line, ink === 'elastic'), ink);
    if (ink === 'glider') paintHeldGlider(ctx, game, line);
  } else {
    const { globalAlpha } = ctx;
    ctx.globalAlpha = globalAlpha * 0.55;
    stroke(ctx, line, COLORS.inkEdge, STROKE_W);
    stroke(ctx, line, COLORS.goalHalo, STROKE_W - INK_INSET);
    ctx.globalAlpha = globalAlpha;
    ctx.setLineDash([0.1, 0.16]);
    stroke(ctx, line, COLORS.deny, STROKE_W * 0.55);
    ctx.setLineDash([]);
    const r = 0.24;
    for (const [color, width] of [[COLORS.goalHalo, 0.22], [COLORS.deny, 0.11]] as const) {
      ctx.beginPath();
      for (const k of [-1, 1]) {
        ctx.moveTo(at[0] - r, at[1] - r * k);
        ctx.lineTo(at[0] + r, at[1] + r * k);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }
}

/** The line, or a dot as much wider or narrower than a dot is. */
function stroke(ctx: CanvasRenderingContext2D, line: Vec[], color: string, width: number): void {
  ctx.beginPath();
  if (line.length === 1) {
    ctx.arc(line[0][0], line[0][1], Math.max(0.02, DOT_R + (width - STROKE_W) / 2), 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
    return;
  }
  line.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** A wooden knob on a string, with an arrow either way round. */
function paintKnob(ctx: CanvasRenderingContext2D, [cx, cy]: Vec, [x, y]: Vec): void {
  ctx.beginPath();
  ctx.setLineDash([0.02, 0.17]);
  ctx.moveTo(cx, cy);
  ctx.lineTo(x, y);
  for (const [color, width] of [[COLORS.inkEdge, 0.12], [COLORS.ink, 0.07]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // A bit of the circle it goes along.
  const [r, a] = [Math.hypot(x - cx, y - cy), Math.atan2(y - cy, x - cx)];
  const wide = 0.62 / r;
  for (const [color, width] of [[COLORS.inkEdge, 0.15], [COLORS.ink, 0.085]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(cx, cy, r, a - wide, a + wide);
    ctx.stroke();
    for (const way of [-1, 1]) {
      const end = a + wide * way;
      const [tx, ty] = [cx + r * Math.cos(end), cy + r * Math.sin(end)];
      ctx.beginPath();
      for (const side of [-1, 1]) {
        const back = end - way * (Math.PI / 2) + side * 0.7 + Math.PI;
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx - 0.17 * Math.cos(back), ty - 0.17 * Math.sin(back));
      }
      ctx.stroke();
    }
  }
  ctx.beginPath();
  ctx.arc(x, y, KNOB_R, 0, TAU);
  ctx.fillStyle = P.wood;
  ctx.fill();
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = 0.05;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, KNOB_R * 0.45, 0, TAU);
  ctx.strokeStyle = P.woodEdge;
  ctx.stroke();
}
