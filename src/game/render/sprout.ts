import { SIMPLIFY_EPS } from '../engine';
import type { Game, Pose } from '../engine';
import { DEG, dist, simplify } from '../geometry';
import { reflect } from '../mirror';
import { STROKE_W } from '../stroke';
import type { Vec } from '../types';
import { COLORS, INK_INSET, INK_LOOKS, SH, TAU } from './theme';
import type { Overlay } from './theme';

/*
 * Growing ink. A bud sits on the end that grows, from the moment the pen goes down, and dots run ahead of it to where it will stop as
 * the board stands. What has grown has leaves, and when it is done the bud has opened into two of them.
 */

type Ctx = CanvasRenderingContext2D;

const { edge, fill, shine } = INK_LOOKS.sprout;
const LEAF = '#a9dc6b';
const BUD = '#ffd76a';
/** A leaf every so many metres, the first this far from where the line began to grow, and how long one is. They stick out a little, as a hat does. */
const EVERY = 0.45;
const FIRST = 0.28;
const LEAF_LONG = 0.24;
/** What has grown is painted this far back over the end of what was drawn (m), which covers the rim of its round end. */
const JOIN = 0.07;
/** How far a leaf leans away from the line. */
const LEAN = 52 * DEG;

/** On the backdrop, which is painted once: what never moves. */
export function paintSproutsStatic(_ctx: Ctx, _game: Game): void {}

/** Behind the pieces. */
export function paintSproutsBack(_ctx: Ctx, _game: Game, _overlay: Overlay, _pose: Pose): void {}

/** In front of the pieces and of what has been drawn, and of the dark as well: at night ink shines, so what grows of it does too. */
export function paintSprouts(ctx: Ctx, game: Game, _overlay: Overlay, pose: Pose): void {
  const { sprouts } = game;
  if (!sprouts) return;
  lines(ctx, game, pose);
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  // Where each will get to, while everything waits for the player.
  if (game.status === 'ready') for (const s of sprouts.growing) if (!s.shape.gone) ahead(ctx, sprouts.outlook(s));
  // The line in hand, and its reflection.
  if (game.stroke && game.strokeInk === 'sprout' && game.stroke.length > 1 && (game.status === 'ready' || game.status === 'running')) {
    const line = simplify(game.stroke, SIMPLIFY_EPS);
    for (const each of game.mirror ? [line, reflect(line)] : [line]) {
      const reach = sprouts.reachOf(each);
      if (!reach) continue;
      ahead(ctx, reach);
      bud(ctx, reach.from, wayBetween(reach.from, reach.to) ?? wayBetween(each[each.length - 2], reach.from) ?? [1, 0]);
    }
  }
  ctx.restore();
}

/** What has grown and what is growing: the stretch that the picture of the line has yet to get, leaves and the bud. */
function lines(ctx: Ctx, game: Game, pose: Pose): void {
  const { sprouts } = game;
  if (!sprouts) return;
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const g of sprouts.grown) {
    if (g.shape.gone || g.shape.points !== g.points || game.fires?.fuseOf(g.shape)) continue;
    const p = game.pose(g.shape, pose);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    leaves(ctx, g.from, g.way, g.length);
    opened(ctx, [g.from[0] + g.way[0] * g.length, g.from[1] + g.way[1] * g.length], g.way);
    ctx.restore();
  }
  for (const s of sprouts.growing) {
    if (s.shape.gone) continue;
    const p = game.pose(s.shape, pose);
    const long = sprouts.shown(s);
    const tip: Vec = [s.from[0] + s.way[0] * long, s.from[1] + s.way[1] * long];
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    if (long > 0) {
      stretch(ctx, s.from, tip);
      leaves(ctx, s.from, s.way, long);
    }
    bud(ctx, tip, s.way);
    ctx.restore();
  }
  ctx.restore();
}

/** For a hint: where this line will have grown to, paler than what is to be drawn, and the bud on the end that grows. */
export function paintSproutHint(ctx: Ctx, game: Game, points: Vec[]): void {
  const reach = game.sprouts?.reachOf(points);
  if (!reach) return;
  ctx.save();
  ctx.lineCap = 'round';
  if (dist(reach.from, reach.to) > 0.05) {
    ctx.globalAlpha = 0.5;
    ctx.setLineDash([0.1, 0.18]);
    for (const [color, width] of [[edge, 0.12], [fill, 0.06]] as const) {
      ctx.beginPath();
      ctx.moveTo(...reach.from);
      ctx.lineTo(...reach.to);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
  bud(ctx, reach.from, wayBetween(reach.from, reach.to) ?? wayBetween(points[points.length - 2], reach.from) ?? [1, 0]);
  ctx.restore();
}

const wayBetween = (a: Vec, b: Vec): Vec | null => (dist(a, b) > 1e-3 ? [(b[0] - a[0]) / dist(a, b), (b[1] - a[1]) / dist(a, b)] : null);

/** Dots from the bud to where it will stop, and a ring there. */
function ahead(ctx: Ctx, { from, to }: { from: Vec; to: Vec }): void {
  if (dist(from, to) < 0.12) return;
  ctx.save();
  ctx.globalAlpha = 0.7;
  ctx.setLineDash([0, 0.2]);
  for (const [color, width] of [[COLORS.ink, 0.1], [edge, 0.055]] as const) {
    ctx.beginPath();
    ctx.moveTo(...from);
    ctx.lineTo(...to);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(to[0], to[1], 0.1, 0, TAU);
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 0.09;
  ctx.stroke();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 0.045;
  ctx.stroke();
  ctx.restore();
}

/** What has grown so far, as the ink looks, on top of the picture of what was drawn. */
function stretch(ctx: Ctx, from: Vec, to: Vec): void {
  const line = (color: string, width: number, dx = 0, dy = 0) => {
    ctx.beginPath();
    ctx.moveTo(from[0] + dx, from[1] + dy);
    ctx.lineTo(to[0] + dx, to[1] + dy);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  // Flat where it joins what was drawn, so that no seam shows there. The bud sits on the other end.
  ctx.lineCap = 'butt';
  line(edge, STROKE_W);
  const [ux, uy] = wayBetween(from, to) ?? [0, 0];
  ctx.beginPath();
  ctx.moveTo(from[0] - ux * JOIN, from[1] - uy * JOIN);
  ctx.lineTo(...to);
  ctx.strokeStyle = fill;
  ctx.lineWidth = STROKE_W - INK_INSET;
  ctx.stroke();
  if (shine) {
    ctx.setLineDash(shine.dash);
    line(shine.color, shine.width);
    ctx.setLineDash([]);
  }
  ctx.lineCap = 'round';
}

/** Leaves to either side in turn. The one nearest the bud is still unfolding. */
function leaves(ctx: Ctx, from: Vec, way: Vec, long: number): void {
  const turn = Math.atan2(way[1], way[0]);
  for (let k = 0, at = FIRST; at < long; k++, at += EVERY) {
    const side = k % 2 ? -1 : 1;
    const size = LEAF_LONG * Math.min(1, (long - at) / 0.3);
    leaf(ctx, [from[0] + way[0] * at - way[1] * side * 0.04, from[1] + way[1] * at + way[0] * side * 0.04], turn + side * LEAN, size);
  }
}

function leaf(ctx: Ctx, [x, y]: Vec, turn: number, size: number): void {
  if (size < 0.03) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(size * 0.45, size * 0.42, size, 0);
  ctx.quadraticCurveTo(size * 0.45, -size * 0.42, 0, 0);
  ctx.fillStyle = LEAF;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 0.03;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(size * 0.15, 0);
  ctx.lineTo(size * 0.7, 0);
  ctx.lineWidth = 0.02;
  ctx.stroke();
  ctx.restore();
}

/** Shut, and pointing the way it will go. */
function bud(ctx: Ctx, [x, y]: Vec, way: Vec): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(way[1], way[0]));
  ctx.beginPath();
  ctx.arc(SH[0], SH[1], 0.13, 0, TAU);
  ctx.fillStyle = COLORS.shadow;
  ctx.fill();
  // Pointed in front and round behind.
  ctx.beginPath();
  ctx.moveTo(0.24, 0);
  ctx.quadraticCurveTo(0.13, 0.15, 0, 0.12);
  ctx.arc(0, 0, 0.12, TAU / 4, (3 * TAU) / 4);
  ctx.quadraticCurveTo(0.13, -0.15, 0.24, 0);
  ctx.closePath();
  ctx.fillStyle = BUD;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 0.04;
  ctx.stroke();
  // The green cup that it sits in.
  ctx.beginPath();
  ctx.arc(0, 0, 0.12, TAU / 4, (3 * TAU) / 4);
  ctx.quadraticCurveTo(0.02, 0, 0, 0.12);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Open: it has done growing. */
function opened(ctx: Ctx, at: Vec, way: Vec): void {
  const turn = Math.atan2(way[1], way[0]);
  leaf(ctx, at, turn + 38 * DEG, LEAF_LONG);
  leaf(ctx, at, turn - 38 * DEG, LEAF_LONG);
}
