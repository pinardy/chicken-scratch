import { RING_TIME } from '../echo';
import type { Game } from '../engine';
import { dist, lerp, pathLength } from '../geometry';
import { DOT_R, STROKE_W } from '../stroke';
import type { Vec } from '../types';
import { COLORS, INK_LOOKS, TAU } from './theme';

/**
 * Where an echo is to come, and when: a pale sleeve with a dashed edge where the line will be, wider than the line so that it
 * can be seen around the first one. It fills up from one end to the other, and when it is full the line is there. If
 * something is in the way by then it stays full, with a sign to say that it is waiting at the place that has to be free.
 */

type Ctx = CanvasRenderingContext2D;

/** How far the sleeve sticks out around the line (m). */
const ROOM = 0.075;
/** The dashes of its edge, and the gaps (m). */
const DASH = [0.14, 0.12];
const SIGN_R = 0.24;
const { edge, fill } = INK_LOOKS.echo;

export function paintEchoes(ctx: Ctx, game: Game, still: boolean): void {
  if (!game.echoes) return;
  // Once it is all over nothing more comes.
  if (game.status === 'ready' || game.status === 'running') {
    const { coming } = game.echoes;
    for (const echo of coming) paintSleeve(ctx, echo.line, game.echoes.progress(echo));
    for (const { stuck } of coming) if (stuck) paintWaiting(ctx, stuck);
  }
  if (still) return;
  for (const { line, at } of game.echoes.rings) {
    const age = (game.echoes.time - at) / RING_TIME;
    if (age >= 0 && age < 1) paintRing(ctx, line, age);
  }
}

function paintSleeve(ctx: Ctx, line: Vec[], done: number): void {
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  // The edge is a wide dashed band with a paler one on top of it, which costs no more than two strokes.
  ctx.globalAlpha = 0.75;
  band(ctx, line, ROOM + 0.03, edge, DASH);
  ctx.globalAlpha = 1;
  band(ctx, line, ROOM - 0.015, COLORS.ink);
  if (done > 0) {
    ctx.globalAlpha = 0.9;
    if (line.length > 1) band(ctx, upTo(line, done), ROOM - 0.045, fill);
    else paintSlice(ctx, line[0], done);
  }
  ctx.restore();
}

/** The line, this much wider on either side. */
function band(ctx: Ctx, line: Vec[], more: number, color: string, dash: number[] = []): void {
  if (line.length < 2) {
    ctx.beginPath();
    ctx.arc(line[0][0], line[0][1], DOT_R + more, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
    return;
  }
  ctx.beginPath();
  line.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.strokeStyle = color;
  ctx.lineWidth = STROKE_W + 2 * more;
  ctx.lineCap = dash.length ? 'butt' : 'round';
  ctx.setLineDash(dash);
  ctx.stroke();
  ctx.setLineDash([]);
}

/** A dot has no length to fill up along, so it goes round like a clock. */
function paintSlice(ctx: Ctx, [x, y]: Vec, done: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, DOT_R + ROOM - 0.045, TAU / 4, TAU / 4 - done * TAU, true);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

/** The first part of a line, up to this share of it. */
function upTo(line: Vec[], share: number): Vec[] {
  let left = pathLength(line) * share;
  const out = [line[0]];
  for (let i = 1; i < line.length && left > 0; i++) {
    const d = dist(line[i - 1], line[i]);
    out.push(d <= left ? line[i] : lerp(line[i - 1], line[i], left / d));
    left -= d;
  }
  return out;
}

/** Two bars, as on any button that says pause. */
function paintWaiting(ctx: Ctx, [x, y]: Vec): void {
  ctx.beginPath();
  ctx.arc(x, y, SIGN_R, 0, TAU);
  ctx.fillStyle = edge;
  ctx.fill();
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 0.04;
  ctx.stroke();
  ctx.fillStyle = COLORS.ink;
  for (const side of [-1, 1]) ctx.fillRect(x + side * 0.075 - 0.03, y - 0.1, 0.06, 0.2);
}

/** It has come: its outline goes out from it like a ring in water. */
function paintRing(ctx: Ctx, line: Vec[], age: number): void {
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.globalAlpha = 0.5 * (1 - age);
  band(ctx, line, 0.05 + 0.28 * age, fill);
  ctx.restore();
}
