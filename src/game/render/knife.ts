import type { Game } from '../engine';
import { lerp, pathLength } from '../geometry';
import type { Vec } from '../types';
import { dashes } from './marks';
import { COLORS, P, TAU, strokeMark, trace, type Overlay } from './theme';

/** The knife at work: the swipe across the board, a ring wherever it would cut something, and in a replay or a hint the knife itself. */

const K = { steel: '#e4ebf0', shade: '#b3c1cb', edge: '#3c4a55', grip: '#8a5a35', gripEdge: '#3a2418' };
/** Its tip is at the origin, and the rest of it goes along +x. */
const BLADE: Vec[] = [[0, 0], [0.3, 0.17], [0.85, 0.17], [0.85, -0.05]];
const GRIP = { from: 0.85, long: 0.6, wide: 0.24 };
/** Held like a pencil, down and to the right of what it points at. */
const HELD = -0.75;

type Ctx = CanvasRenderingContext2D;

/** Over the shapes: the swipe that is being made. */
export function paintKnife(ctx: Ctx, game: Game, { slice }: Overlay): void {
  if (!game.knife) return;
  const { cutting } = game;
  if (cutting) {
    const to = lerp(cutting.from, cutting.to, cutting.done);
    paintSwipe(ctx, game, cutting.from, to);
    paintBlade(ctx, to);
  } else if (slice) paintSwipe(ctx, game, slice.from, slice.to);
}

function paintSwipe(ctx: Ctx, game: Game, from: Vec, to: Vec): void {
  ctx.save();
  ctx.beginPath();
  trace(ctx, [from, to]);
  strokeMark(ctx, 0.05, 'ink');
  for (const [x, y] of game.knife!.spots(from, to)) {
    ctx.beginPath();
    ctx.arc(x, y, 0.27, 0, TAU);
    strokeMark(ctx, 0.08);
  }
  ctx.restore();
}

/** Where a known solution makes a cut. */
export function paintCutHint(ctx: Ctx, { from, to }: { from: Vec; to: Vec }): void {
  ctx.save();
  ctx.setLineDash(dashes(pathLength([from, to]), 0.16));
  ctx.beginPath();
  ctx.moveTo(...from);
  ctx.lineTo(...to);
  strokeMark(ctx, 0.07);
  ctx.setLineDash([]);
  // At the lower end, or it would lie over the line that it is about.
  paintBlade(ctx, to[1] < from[1] ? to : from);
  ctx.restore();
}

/** On the picture of a win: the cut as a chalk line, with a nick across either end. */
export function paintCutTrace(ctx: Ctx, { from, to }: { from: Vec; to: Vec }): void {
  const long = pathLength([from, to]) || 1;
  const [x, y] = [(0.16 * (from[1] - to[1])) / long, (0.16 * (to[0] - from[0])) / long];
  ctx.beginPath();
  ctx.moveTo(...from);
  ctx.lineTo(...to);
  for (const [px, py] of [from, to]) {
    ctx.moveTo(px - x, py - y);
    ctx.lineTo(px + x, py + y);
  }
  for (const [color, width] of [['rgba(58, 36, 24, 0.55)', 0.13], ['rgba(255, 250, 240, 0.95)', 0.07]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

/** A kitchen knife with its tip at p. */
function paintBlade(ctx: Ctx, [px, py]: Vec): void {
  const shape = (points: () => void, fill: string, edge?: string) => {
    ctx.beginPath();
    points();
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (!edge) return;
    ctx.strokeStyle = edge;
    ctx.lineWidth = 0.045;
    ctx.stroke();
  };
  const blade = () => {
    ctx.moveTo(...BLADE[0]);
    ctx.quadraticCurveTo(0.1, 0.15, ...BLADE[1]);
    ctx.lineTo(...BLADE[2]);
    ctx.lineTo(...BLADE[3]);
  };
  const grip = () => ctx.roundRect(GRIP.from, 0.19 - GRIP.wide, GRIP.long, GRIP.wide, 0.08);
  for (const pass of ['shadow', 'body'] as const) {
    ctx.save();
    ctx.translate(px + (pass === 'shadow' ? 0.05 : 0), py - (pass === 'shadow' ? 0.06 : 0));
    ctx.rotate(HELD);
    if (pass === 'shadow') {
      shape(blade, COLORS.shadow);
      shape(grip, COLORS.shadow);
    } else {
      shape(blade, K.steel, K.edge);
      ctx.beginPath();
      trace(ctx, [[0.32, 0.09], [0.78, 0.09]]);
      ctx.strokeStyle = K.shade;
      ctx.lineWidth = 0.04;
      ctx.stroke();
      shape(grip, K.grip, K.gripEdge);
      for (const x of [0.2, 0.42]) shape(() => ctx.arc(GRIP.from + x, 0.07, 0.035, 0, TAU), P.cream);
    }
    ctx.restore();
  }
}
