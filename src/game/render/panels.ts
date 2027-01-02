import type { Game, Pose } from '../engine';
import { copiesOn, framesOf } from '../panels';
import { DOT_R, STROKE_W } from '../stroke';
import type { Vec } from '../types';
import { COLORS, INK_INSET, P, SH, TAU, inkLook, strokeMark, type Overlay } from './theme';

/*
 * The frame between the small boards of a triplet: dark timber, as thick as it is solid, with a nail every so often. And, while a line
 * is being drawn on one board, the same line on the others.
 */

/** From one nail to the next (m). */
const NAILS = 1.6;
/** A copy is this much paler until it is there, as a reflection is. */
const PALE = 0.55;
/** At night: the same glint as the rim of the ground. */
const NIGHT = 'rgba(176, 200, 246, 0.62)';

/** On the backdrop, which is painted once: what never moves. */
export function paintPanelsStatic(ctx: CanvasRenderingContext2D, game: Game): void {
  if (!game.panels) return;
  const frames = framesOf(game.panels.cut, game.height);
  ctx.save();
  ctx.fillStyle = COLORS.shadow;
  for (const { x, y, w, h } of frames) ctx.fillRect(x + SH[0], y + SH[1], w, h);
  for (const { x, y, w, h } of frames) {
    const upright = h > w;
    ctx.fillStyle = P.timber;
    ctx.fillRect(x, y, w, h);
    // The grain runs along it, in two broken lines.
    const [len, thick] = upright ? [h, w] : [w, h];
    const along = (s: number, t: number): Vec => (upright ? [x + t, y + s] : [x + s, y + t]);
    ctx.beginPath();
    for (let s = 0.3; s < len; s += 2.4) {
      ctx.moveTo(...along(s, thick * 0.3));
      ctx.lineTo(...along(Math.min(len, s + 1.5), thick * 0.3));
      ctx.moveTo(...along(Math.min(len, s + 1), thick * 0.72));
      ctx.lineTo(...along(Math.min(len, s + 2.1), thick * 0.72));
    }
    ctx.strokeStyle = P.timberGrain;
    ctx.lineWidth = 0.03;
    ctx.stroke();
    ctx.strokeStyle = P.timberEdge;
    ctx.lineWidth = 0.035;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = P.nail;
    for (let s = 0.4; s < len - 0.2; s += NAILS) {
      ctx.beginPath();
      ctx.arc(...along(s, thick / 2), 0.045, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** At night: just where they are. */
export function paintNightPanels(ctx: CanvasRenderingContext2D, game: Game): void {
  if (!game.panels) return;
  ctx.strokeStyle = NIGHT;
  ctx.lineWidth = 0.05;
  for (const { x, y, w, h } of framesOf(game.panels.cut, game.height)) ctx.strokeRect(x, y, w, h);
}

/** Behind the pieces. */
export function paintPanelsBack(_ctx: CanvasRenderingContext2D, _game: Game, _overlay: Overlay, _pose: Pose): void {}

function path(ctx: CanvasRenderingContext2D, line: Vec[]): void {
  ctx.beginPath();
  line.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
}

/** A ring round a place on another board where something is in the way. */
function ring(ctx: CanvasRenderingContext2D, [x, y]: Vec): void {
  ctx.strokeStyle = COLORS.deny;
  ctx.lineWidth = 0.06;
  for (const r of [0.2, 0.42]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
  }
}

/** In front of the pieces and of what has been drawn. */
export function paintPanels(ctx: CanvasRenderingContext2D, game: Game, overlay: Overlay, _pose: Pose): void {
  const { panels, stroke, level } = game;
  if (!panels) return;
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  // The "draw here" of a first level, on the boards where nobody has to draw it.
  if (level.guide && !overlay.hint && game.status === 'ready' && game.drawn.length === 0 && !stroke && !game.pull) {
    ctx.setLineDash([0.22, 0.2]);
    ctx.lineDashOffset = -overlay.clock * 0.6;
    ctx.globalAlpha = (0.7 + 0.3 * Math.sin(overlay.clock * 3)) * PALE;
    for (const copy of copiesOn(panels.cut, level.guide)) {
      path(ctx, copy);
      strokeMark(ctx, STROKE_W * 0.4, 'ink');
    }
    ctx.setLineDash([]);
  }
  if (stroke) {
    const { edge, fill } = inkLook(game.strokeInk);
    ctx.globalAlpha = PALE;
    for (const copy of copiesOn(panels.cut, stroke)) {
      for (const [color, width] of [[edge, STROKE_W], [fill, STROKE_W - INK_INSET]] as const) {
        // A dot first, as the line itself has: a tap shows before the pointer has moved.
        ctx.beginPath();
        ctx.arc(copy[0][0], copy[0][1], DOT_R - (STROKE_W - width) / 2, 0, TAU);
        ctx.fillStyle = color;
        ctx.fill();
        if (copy.length < 2) continue;
        path(ctx, copy);
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    // It stopped for something that is in the way on another board: that is where to look.
    if (game.strokeBlocked && game.blockedAt) for (const at of panels.stops(stroke[stroke.length - 1], game.blockedAt)) ring(ctx, at);
  }
  // And a line that couldn't begin for the same reason.
  if (overlay.deny && overlay.deny.fade > 0) {
    ctx.globalAlpha = overlay.deny.fade;
    for (const at of panels.taken(overlay.deny.at)) ring(ctx, at);
  }
  ctx.restore();
}
