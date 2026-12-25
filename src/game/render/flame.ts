import { cartPlan } from '../carts';
import type { PieceDef, Vec } from '../types';
import { P, TAU } from './theme';

/** Flames, in layers of cut paper, and the tag on things that can burn. */
export const F = {
  outer: '#e2512a',
  outerEdge: '#8f2d14',
  mid: '#f8a02f',
  inner: '#ffe58f',
  char: '#33231c',
  charEdge: '#1c120d',
  ember: '#ff8b2e',
  ash: '#6d625b',
  ashLight: '#9a8f86',
  log: '#8a5a2b',
  logEnd: '#d9a969',
  stone: '#a9b0b5',
  stoneDark: '#767f86',
  smoke: '92, 84, 80',
  steam: '255, 255, 255',
};

export type Ctx = CanvasRenderingContext2D;

export interface Tongue {
  x: number;
  /** Where it stands. */
  y: number;
  w: number;
  h: number;
  /** Tells one from the next, so that they don't all flicker together. */
  seed: number;
  /** How far the tip is blown over (m). */
  blown: Vec;
}

/**
 * Tongues of flame, each layer under the next so that neighbours melt into one fire. `clock` makes them flicker. It
 * stands still for people who prefer less movement, and then they keep their shape.
 */
export function paintTongues(ctx: Ctx, tongues: Tongue[], clock: number): void {
  const layer = (wide: number, high: number, fill: string, edge?: string) => {
    ctx.beginPath();
    for (const t of tongues) {
      const beat = 1 + 0.1 * Math.sin(clock * 11 + t.seed * 2.1) + 0.06 * Math.sin(clock * 17.3 + t.seed * 4.7);
      const sway = 0.16 * t.w * Math.sin(clock * 6.5 + t.seed * 1.7);
      flamePath(ctx, t.x, t.y, (t.w * wide) / 2, t.h * high * beat, sway + t.blown[0] * high, t.blown[1] * high, t.seed % 2 ? 1 : -1);
    }
    if (edge) {
      ctx.strokeStyle = edge;
      ctx.lineWidth = 0.055;
      ctx.stroke();
    }
    ctx.fillStyle = fill;
    ctx.fill();
  };
  ctx.lineJoin = 'round';
  layer(1, 1, F.outer, F.outerEdge);
  layer(0.68, 0.7, F.mid);
  layer(0.36, 0.42, F.inner);
}

/** One tongue: round at the foot, with a tip that curls to one side. */
function flamePath(ctx: Ctx, x: number, y: number, r: number, h: number, dx: number, dy: number, curl: 1 | -1): void {
  const tip: Vec = [x + dx + curl * r * 0.25, y + h + dy];
  ctx.moveTo(x - r, y);
  ctx.bezierCurveTo(x - r * 1.1, y + h * 0.42, x - r * 0.1 + dx * 0.5, y + h * 0.5, ...tip);
  ctx.bezierCurveTo(x + r * 0.5 + dx * 0.5, y + h * 0.62, x + r * 1.15, y + h * 0.4, x + r, y);
  ctx.bezierCurveTo(x + r * 0.9, y - r * 0.75, x - r * 0.9, y - r * 0.75, x - r, y);
  ctx.closePath();
}

/** A paper tag with a flame on it, on everything that can burn. The current frame is that of the piece. */
export function paintTag(ctx: Ctx, def: PieceDef): void {
  const { shape } = def;
  let at: Vec = [0, 0];
  let room = 0.8;
  if (shape.kind === 'box' || shape.kind === 'plank') room = Math.min(shape.w, shape.h);
  else if (shape.kind === 'ball') room = shape.r * 1.6;
  else if (shape.kind === 'cup') [at, room] = [[0, -shape.h / 2 + shape.t / 2], shape.t];
  else if (shape.kind === 'cart') {
    // In the middle of the bed, between the wheels.
    const [[, low], , [, high]] = cartPlan(shape).parts[0];
    [at, room] = [[0, (low + high) / 2], (high - low) * 1.2];
  } else if (shape.kind === 'poly') at = shape.points.reduce(([x, y], p) => [x + p[0] / shape.points.length, y + p[1] / shape.points.length], [0, 0]);
  const r = Math.min(0.23, room * 0.42);
  ctx.save();
  ctx.translate(...at);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = P.cream;
  ctx.fill();
  ctx.strokeStyle = P.timber;
  ctx.lineWidth = Math.min(0.04, r * 0.25);
  ctx.stroke();
  ctx.beginPath();
  flamePath(ctx, 0, -r * 0.3, r * 0.5, r * 1.05, 0, 0, 1);
  ctx.fillStyle = F.outer;
  ctx.fill();
  ctx.restore();
}
