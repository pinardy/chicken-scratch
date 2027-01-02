import type { Game, Pose } from '../engine';
import { PUFF_TIME, upFor } from '../hop';
import type { Vec } from '../types';
import { COLORS, P, TAU, strokeMark, type Overlay } from './theme';

/*
 * How a hop looks. A hen who could hop right now has her feet out, and they step along as she rolls. From a hop until she lands her
 * legs hang down, stretched at first, and where she took off there is a puff of dust. With no hop left, and on anyone who has nothing
 * under her, the feet are tucked in: so they say at a glance whether a tap would do anything.
 */

type Ctx = CanvasRenderingContext2D;

/** Radians of her step per metre rolled. */
const STRIDE = 7;
/** Dust is this colour, whatever the ground. */
const DUST = '255, 246, 227';
/** How long her legs are stretched after taking off (s). */
const STRETCH = 0.22;

/** On the backdrop, which is painted once: what never moves. */
export function paintHopsStatic(_ctx: Ctx, _game: Game): void {}

/** Behind the pieces: the feet, which stick out from under her, and the dust. `overlay.clock` is 0 for people who prefer less movement. */
export function paintHopsBack(ctx: Ctx, game: Game, overlay: Overlay, pose: Pose): void {
  const { hops } = game;
  if (!hops) return;
  const still = overlay.clock === 0;
  for (const puff of hops.puffs) {
    const t = (hops.time - puff.time) / PUFF_TIME;
    if (t < 1) paintPuff(ctx, puff.at, puff.up, still ? 0.4 : t);
  }
  const ready = hops.left > 0 && game.status !== 'won' && game.status !== 'lost';
  for (const hen of hops.hoppers()) {
    const { body, def } = hen;
    // A sleepwalker has feet of her own (walker.ts).
    if (def.shape.kind !== 'ball' || def.walks !== undefined || game.eggs?.isBroken(body) || game.fires?.isBurnt(body) || game.bubbles?.holds(body)) continue;
    const aloft = hops.inHop(body);
    if (!aloft && !(ready && hops.canHop(hen))) continue;
    const p = game.pose(hen, pose);
    const up = upFor(body);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(-up[0], up[1]));
    if (aloft) paintLegs(ctx, def.shape.r, Math.max(0, 1 - hops.sinceHop(body) / STRETCH));
    else paintFeet(ctx, def.shape.r, still ? 0 : -p.a * def.shape.r * STRIDE);
    ctx.restore();
  }
}

/** In front of the pieces and of what has been drawn. Nothing of a hop is. */
export function paintHops(_ctx: Ctx, _game: Game, _overlay: Overlay, _pose: Pose): void {}

function leg(ctx: Ctx): void {
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = 0.13;
  ctx.stroke();
  ctx.strokeStyle = P.straw;
  ctx.lineWidth = 0.065;
  ctx.stroke();
}

/** Standing: a foot out on either side, on the ground she stands on. `step` is how far she has rolled, as an angle. */
function paintFeet(ctx: Ctx, r: number, step: number): void {
  for (const [side, phase] of [[-1, 0], [1, Math.PI]] as const) {
    const x = side * (r * 0.5 + 0.1) + (step ? 0.07 * Math.sin(step + phase) : 0);
    const y = -r + 0.055 + (step ? 0.05 * Math.max(0, Math.cos(step + phase)) : 0);
    ctx.beginPath();
    ctx.moveTo(side * r * 0.4, -r * 0.7);
    ctx.lineTo(x, y);
    ctx.moveTo(x - 0.09, y);
    ctx.lineTo(x + 0.15, y);
    leg(ctx);
  }
}

/** In the air: both legs down, long right after the push (`stretch` 1) and then drawn up a little. */
function paintLegs(ctx: Ctx, r: number, stretch: number): void {
  const y = -r - 0.1 - 0.12 * stretch;
  for (const side of [-1, 1]) {
    const x = side * r * 0.3;
    ctx.beginPath();
    ctx.moveTo(x, -r * 0.8);
    ctx.lineTo(x, y);
    ctx.moveTo(x - 0.07, y - 0.03);
    ctx.lineTo(x + 0.13, y - 0.05);
    leg(ctx);
  }
}

/** Dust that spreads along the ground to both sides and thins out. `t` runs from 0 to 1. */
function paintPuff(ctx: Ctx, [x, y]: Vec, up: Vec, t: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(-up[0], up[1]));
  ctx.fillStyle = `rgba(${DUST}, ${(0.85 * (1 - t)).toFixed(3)})`;
  ctx.beginPath();
  for (const [side, far, high, size] of [[-1, 0.5, 0.1, 0.13], [1, 0.5, 0.1, 0.13], [-1, 0.28, 0.2, 0.1], [1, 0.28, 0.2, 0.1], [-1, 0.72, 0.05, 0.08], [1, 0.72, 0.05, 0.08]]) {
    const cx = side * (0.12 + far * t);
    ctx.moveTo(cx + size, high * t + 0.06);
    ctx.arc(cx, high * t + 0.06, size * (0.7 + 0.5 * t), 0, TAU);
  }
  ctx.fill();
  ctx.restore();
}

/** A hint: have the hen in the ring hop. The ring is the whistle's, and the badge on it has an arrow that goes up and comes down again. */
export function paintHopHint(ctx: Ctx, [x, y]: Vec): void {
  const r = 0.75;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.setLineDash([0.22, 0.171]);
  strokeMark(ctx, 0.08);
  ctx.setLineDash([]);
  // On the side where there is room for it.
  const bx = x + (x > 8.6 ? -1 : 1) * r * 0.75;
  const by = y + r * 0.75;
  ctx.beginPath();
  ctx.arc(bx, by, 0.29, 0, TAU);
  ctx.fillStyle = COLORS.goal;
  ctx.fill();
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 0.06;
  ctx.stroke();
  ctx.beginPath();
  arch(ctx, bx, by - 0.03, 0.3);
  ctx.stroke();
  ctx.restore();
}

/** An arch with an arrowhead where it comes down, `w` wide. Only the path. */
function arch(ctx: Ctx, x: number, y: number, w: number): void {
  const h = w / 2;
  ctx.moveTo(x - h, y - h * 0.6);
  ctx.quadraticCurveTo(x, y + h * 1.9, x + h, y - h * 0.6);
  ctx.moveTo(x + h - 0.11, y - h * 0.5);
  ctx.lineTo(x + h, y - h * 0.6);
  ctx.lineTo(x + h + 0.02, y - h * 0.6 + 0.12);
}

/** In the picture to share: where the player had her hop, an arch over the place. Only the path. */
export function hopTrace(ctx: Ctx, [x, y]: Vec): void {
  arch(ctx, x, y + 0.5, 0.9);
}
