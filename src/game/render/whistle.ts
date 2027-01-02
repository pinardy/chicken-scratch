import type { Body } from 'planck';
import type { Game } from '../engine';
import type { Vec } from '../types';
import { HOLD, bodiesOfAny, outlineOf, type Listener } from '../whistle';
import { COLORS, TAU, strokeMark, type Overlay } from './theme';

/** What stands still for a while: a bright rim around it, and a clock that runs down. */

const RIM = 0.13;
/** Around small things the clock is a ring. On anything longer than this from its middle (m) it is a little dial. */
const SMALL = 0.8;
const DIAL = 0.42;
/** For the last bit of it (s) the clock blinks. */
const LAST = 0.8;

/** All that is solid of it, as one path. */
export function trace(ctx: CanvasRenderingContext2D, body: Body): void {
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

function rim(ctx: CanvasRenderingContext2D, of: Listener, dash: number[], fill: string): void {
  ctx.beginPath();
  for (const body of bodiesOfAny(of)) if (body.isActive()) trace(ctx, body);
  ctx.setLineDash(dash);
  ctx.lineCap = 'butt';
  ctx.strokeStyle = COLORS.inkEdge;
  ctx.lineWidth = 2 * RIM + 0.1;
  ctx.stroke();
  ctx.strokeStyle = fill;
  ctx.lineWidth = 2 * RIM;
  ctx.stroke();
}

/** Behind everything that moves, so that only what sticks out is seen of it: what stands still, and with the whistle in hand all that would. */
export function paintRims(ctx: CanvasRenderingContext2D, { whistles }: Game, { whistling }: Overlay): void {
  if (!whistles || (!whistling && !whistles.holds.length)) return;
  ctx.save();
  if (whistling) for (const of of whistles.listeners()) if (!whistles.holdOn(of)) rim(ctx, of, [0.2, 0.16], COLORS.ink);
  for (const { of } of whistles.holds) rim(ctx, of, [], COLORS.mark);
  ctx.restore();
}

function boxOf(bodies: Body[]): { at: Vec; far: number } {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const body of bodies) {
    if (!body.isActive()) continue;
    for (let f = body.getFixtureList(); f; f = f.getNext()) {
      const { lowerBound: lo, upperBound: hi } = f.getAABB(0);
      if (!f.isSensor()) [x0, y0, x1, y1] = [Math.min(x0, lo.x), Math.min(y0, lo.y), Math.max(x1, hi.x), Math.max(y1, hi.y)];
    }
  }
  return { at: [(x0 + x1) / 2, (y0 + y1) / 2], far: Math.max(x1 - x0, y1 - y0) / 2 };
}

/** Over everything: how long each of them has left. */
export function paintClocks(ctx: CanvasRenderingContext2D, { whistles }: Game, still: boolean): void {
  if (!whistles) return;
  for (const hold of whistles.holds) {
    const { at, far } = boxOf(hold.bodies);
    if (!Number.isFinite(far)) continue;
    const left = whistles.leftOf(hold);
    const small = far <= SMALL;
    const r = small ? far + 0.34 : DIAL;
    const [x, y] = at;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    if (!small) {
      ctx.fillStyle = COLORS.ink;
      ctx.fill();
    }
    ctx.strokeStyle = COLORS.inkEdge;
    ctx.lineWidth = 0.27;
    ctx.stroke();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 0.18;
    ctx.stroke();
    if (still || left * HOLD > LAST || Math.floor(left * HOLD * 8) % 2) {
      ctx.beginPath();
      // From the top, clockwise. Up is up here, so that is backwards.
      ctx.arc(x, y, r, TAU / 4, TAU / 4 - left * TAU, true);
      ctx.strokeStyle = COLORS.goal;
      ctx.lineCap = 'butt';
      ctx.stroke();
    }
    if (!small) bars(ctx, x, y, 0.17, COLORS.inkEdge);
    ctx.restore();
  }
}

/** The two bars that mean: stand still. */
function bars(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, color: string): void {
  ctx.fillStyle = color;
  for (const side of [-1, 1]) ctx.fillRect(x + side * 0.55 * h - 0.22 * h, y - h, 0.44 * h, 2 * h);
}

/** A hint: whistle at what is in here. */
export function paintWhistleHint(ctx: CanvasRenderingContext2D, [x, y]: Vec): void {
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
  bars(ctx, bx, by, 0.14, COLORS.ink);
  ctx.restore();
}

/** In the picture to share: where the player whistled, a ring with the two bars in it. Only the path. */
export function whistleTrace(ctx: CanvasRenderingContext2D, [x, y]: Vec): void {
  ctx.arc(x, y, 0.4, 0, TAU);
  for (const side of [-0.12, 0.12]) {
    ctx.moveTo(x + side, y - 0.16);
    ctx.lineTo(x + side, y + 0.16);
  }
}
