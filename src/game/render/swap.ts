import type { Body } from 'planck';
import type { Game, Pose } from '../engine';
import { lessMotion } from '../motion';
import { SWIRL_TIME, middleOf, reachOf } from '../swap';
import type { Vec } from '../types';
import { outlineOf } from '../whistle';
import { COLORS, TAU, strokeMark, type Overlay } from './theme';

/*
 * How a swap looks. With the swap in hand, everything that could change places has a dashed rim, and the one that was tapped first a
 * whole one in gold with a 1 on it. When two have changed places there is a swirl at both ends for a moment, and when they couldn't,
 * a crossed ring.
 */

const RIM = 0.13;
/** How far round each of the two arrows of a swirl goes (radians), and how far the swirl turns while it is there. */
const ARROW = 2.1;
const SPIN = 2.6;

/** On the backdrop, which is painted once: what never moves. There is nothing of a swap there. */
export function paintSwapsStatic(_ctx: CanvasRenderingContext2D, _game: Game): void {}

/** All that is solid of it, as one path. */
function outline(ctx: CanvasRenderingContext2D, body: Body): void {
  const { x, y } = body.getPosition();
  const [c, s] = [Math.cos(body.getAngle()), Math.sin(body.getAngle())];
  for (let f = body.getFixtureList(); f; f = f.getNext()) {
    if (f.isSensor()) continue;
    const { points, r } = outlineOf(f);
    const at = points.map(([px, py]): Vec => [x + px * c - py * s, y + px * s + py * c]);
    if (at.length === 1) {
      ctx.moveTo(at[0][0] + r, at[0][1]);
      ctx.arc(at[0][0], at[0][1], r, 0, TAU);
      continue;
    }
    at.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath();
  }
}

/** Doubling has the same rims (render/clones.ts). */
export function rim(ctx: CanvasRenderingContext2D, { body }: { body: Body }, dash: number[], fill: string): void {
  ctx.beginPath();
  outline(ctx, body);
  ctx.setLineDash(dash);
  ctx.lineCap = 'butt';
  ctx.strokeStyle = COLORS.inkEdge;
  ctx.lineWidth = 2 * RIM + 0.1;
  ctx.stroke();
  ctx.strokeStyle = fill;
  ctx.lineWidth = 2 * RIM;
  ctx.stroke();
}

/** Behind the pieces, so that only what sticks out is seen of it: with the swap in hand, a rim around all that could change places. */
export function paintSwapsBack(ctx: CanvasRenderingContext2D, { swaps, status }: Game, _overlay: Overlay, _pose: Pose): void {
  if (!swaps?.inHand || (status !== 'ready' && status !== 'running')) return;
  ctx.save();
  for (const piece of swaps.candidates()) if (piece !== swaps.picked) rim(ctx, piece, [0.2, 0.16], COLORS.ink);
  if (swaps.picked?.body.isActive()) rim(ctx, swaps.picked, [], COLORS.mark);
  ctx.restore();
}

/** A round badge with something in it, beside what it belongs to: on the side where there is room for it. */
function badge(ctx: CanvasRenderingContext2D, [x, y]: Vec, r: number, fill: string, draw: (bx: number, by: number) => void): void {
  const bx = x + (x > 8.6 ? -1 : 1) * r * 0.75;
  const by = y + r * 0.75;
  ctx.beginPath();
  ctx.arc(bx, by, 0.29, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = COLORS.inkEdge;
  ctx.lineWidth = 0.06;
  ctx.setLineDash([]);
  ctx.stroke();
  draw(bx, by);
}

/** A bent arrow: part of a circle, with a head where it ends. `from` and `by` in radians, anticlockwise. */
function bentArrow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, from: number, by: number, head: number): void {
  const to = from + by;
  ctx.moveTo(x + r * Math.cos(from), y + r * Math.sin(from));
  ctx.arc(x, y, r, from, to, by < 0);
  const [tx, ty] = [x + r * Math.cos(to), y + r * Math.sin(to)];
  // The way it is going at its end, and a barb to either side of that.
  const way = to + (Math.sign(by) * TAU) / 4;
  for (const side of [-1, 1]) {
    const a = way + Math.PI + side * 0.6;
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + head * Math.cos(a), ty + head * Math.sin(a));
  }
}

/** Two arrows that chase each other round. */
function swirl(ctx: CanvasRenderingContext2D, [x, y]: Vec, r: number, turned: number): void {
  ctx.beginPath();
  for (const half of [0, Math.PI]) bentArrow(ctx, x, y, r, turned + half, -ARROW, 0.22);
}

/** In front of the pieces and of what has been drawn: the 1 on the first of the two, a swirl where two have changed places, and a cross where they couldn't. */
export function paintSwaps(ctx: CanvasRenderingContext2D, { swaps, status }: Game, _overlay: Overlay, _pose: Pose): void {
  if (!swaps) return;
  ctx.save();
  const playing = status === 'ready' || status === 'running';
  if (playing && swaps.inHand && swaps.picked?.body.isActive()) {
    badge(ctx, middleOf(swaps.picked.body), Math.max(0.5, reachOf(swaps.picked.body)), COLORS.mark, (bx, by) => {
      ctx.beginPath();
      ctx.moveTo(bx - 0.07, by + 0.07);
      ctx.lineTo(bx + 0.02, by + 0.15);
      ctx.lineTo(bx + 0.02, by - 0.15);
      ctx.strokeStyle = COLORS.inkEdge;
      ctx.lineWidth = 0.07;
      ctx.stroke();
    });
  }
  for (const at of (playing && swaps.refused) || []) {
    ctx.beginPath();
    ctx.arc(at[0], at[1], 0.34, 0, TAU);
    ctx.moveTo(at[0] - 0.24, at[1] + 0.24);
    ctx.lineTo(at[0] + 0.24, at[1] - 0.24);
    ctx.strokeStyle = COLORS.goalHalo;
    ctx.lineWidth = 0.2;
    ctx.stroke();
    ctx.strokeStyle = COLORS.deny;
    ctx.lineWidth = 0.1;
    ctx.stroke();
  }
  const still = lessMotion();
  for (const { at, r, time } of swaps.swirls) {
    const t = (swaps.time - time) / SWIRL_TIME;
    if (t < 0 || t >= 1) continue;
    ctx.globalAlpha = Math.min(1, 2.2 * (1 - t));
    for (const i of [0, 1] as const) {
      // They open a little as they go, and turn opposite ways, as if one wound up what the other let go.
      swirl(ctx, at[i], Math.max(0.5, r[i]) + 0.12 + (still ? 0 : 0.18 * t), still ? 0.6 : (i ? -1 : 1) * SPIN * t + 0.6);
      strokeMark(ctx, 0.09, 'ink');
    }
  }
  ctx.restore();
}

/** A hint: these two change places. A dashed ring round each, and between them two arrows that pass each other. */
export function paintSwapHint(ctx: CanvasRenderingContext2D, { a, b }: { a: Vec; b: Vec }): void {
  const r = 0.75;
  ctx.save();
  ctx.setLineDash([0.22, 0.171]);
  for (const [x, y] of [a, b]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    strokeMark(ctx, 0.08);
  }
  ctx.setLineDash([]);
  ctx.beginPath();
  passing(ctx, a, b, r + 0.12);
  strokeMark(ctx, 0.08);
  ctx.restore();
}

/** From each of two places a bowed arrow to the other, each keeping to its own side. `clear` is how far from the places they begin and end. */
function passing(ctx: CanvasRenderingContext2D, a: Vec, b: Vec, clear: number): void {
  const far = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (far < 2 * clear + 0.3) return;
  const [ux, uy] = [(b[0] - a[0]) / far, (b[1] - a[1]) / far];
  const bow = Math.min(0.9, 0.18 * far);
  for (const [from, dir] of [[a, 1], [b, -1]] as Array<[Vec, number]>) {
    const [dx, dy] = [ux * dir, uy * dir];
    // To the left of its own way, so the two of them are an eye's shape.
    const [nx, ny] = [-dy, dx];
    const [sx, sy] = [from[0] + dx * clear + nx * 0.14, from[1] + dy * clear + ny * 0.14];
    const [ex, ey] = [from[0] + dx * (far - clear) + nx * 0.14, from[1] + dy * (far - clear) + ny * 0.14];
    const [mx, my] = [(sx + ex) / 2 + nx * bow, (sy + ey) / 2 + ny * bow];
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(mx, my, ex, ey);
    const way = Math.atan2(ey - my, ex - mx);
    for (const side of [-1, 1]) {
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex + 0.3 * Math.cos(way + Math.PI + side * 0.5), ey + 0.3 * Math.sin(way + Math.PI + side * 0.5));
    }
  }
}

/** In the picture to share: where the player did it, a small ring at either place and the arrows between. Only the path. */
export function swapTrace(ctx: CanvasRenderingContext2D, { a, b }: { a: Vec; b: Vec }): void {
  for (const [x, y] of [a, b]) {
    ctx.moveTo(x + 0.4, y);
    ctx.arc(x, y, 0.4, 0, TAU);
  }
  passing(ctx, a, b, 0.52);
}
