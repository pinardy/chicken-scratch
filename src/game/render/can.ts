import { SPLASHES } from '../cans';
import type { Game, Pose } from '../engine';
import type { PieceDef } from '../types';
import { P, TAU } from './theme';

/** Watering cans: enamelled tin with a big rose on the spout, a window that shows how much is left, and the drops on their way. */
const C = {
  tin: '#5fa8a0',
  light: '#9fd4cb',
  dark: '#3a7a75',
  edge: '#1d4644',
  water: '#3d8fd0',
  waterLight: '#cdeafb',
  waterEdge: '#1c4f7d',
  empty: '#e9e2cf',
};
type Ctx = CanvasRenderingContext2D;

const sizeOf = ({ shape }: PieceDef) => (shape.kind === 'box' ? shape : { w: 1.1, h: 0.8 });

/** Called with its outline as the current path, as all the painters in pieces.ts are. */
export function paintCan(ctx: Ctx, def: PieceDef): string {
  const { w, h } = sizeOf(def);
  ctx.fillStyle = C.tin;
  ctx.fill();
  ctx.clip();
  if (def.faces === 'left') ctx.scale(-1, 1);
  // The spout is a shade darker than what it comes out of, and its rose lighter.
  ctx.beginPath();
  ctx.moveTo(0.143 * w, -0.3 * h);
  ctx.lineTo(0.6 * w, 0.2 * h);
  ctx.lineTo(0.36 * w, 0.6 * h);
  ctx.lineTo(0.125 * w, 0.1 * h);
  ctx.fillStyle = C.dark;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0.53 * w, 0.2 * h);
  ctx.lineTo(0.36 * w, 0.56 * h);
  ctx.strokeStyle = C.light;
  ctx.lineWidth = 0.17 * h;
  ctx.lineCap = 'butt';
  ctx.stroke();
  ctx.fillStyle = C.edge;
  for (const t of [0.22, 0.5, 0.78]) {
    ctx.beginPath();
    ctx.arc((0.485 - 0.14 * t) * w, (0.2 + 0.3 * t) * h, 0.028 * h + 0.008, 0, TAU);
    ctx.fill();
  }
  // Bands round the foot and the rim, and a strap to hold it by.
  ctx.fillStyle = C.dark;
  ctx.fillRect(-0.5 * w, -0.5 * h, 0.66 * w, 0.1 * h);
  ctx.fillRect(-0.5 * w, 0.4 * h, 0.62 * w, 0.1 * h);
  ctx.beginPath();
  ctx.moveTo(-0.34 * w, 0.3 * h);
  ctx.lineTo(-0.34 * w, -0.3 * h);
  ctx.strokeStyle = C.edge;
  ctx.lineWidth = 0.1 * w;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = C.light;
  ctx.lineWidth = 0.05 * w;
  ctx.stroke();
  windowOn(ctx, def, 1);
  return C.edge;
}

/** How full it is. The window keeps to the can, and so does the water in it: it is a gauge. */
function windowOn(ctx: Ctx, def: PieceDef, left: number): void {
  const { w, h } = sizeOf(def);
  const [x, y, wide, high] = [-0.2 * w, -0.3 * h, 0.22 * w, 0.6 * h];
  ctx.fillStyle = C.empty;
  ctx.fillRect(x, y, wide, high);
  ctx.fillStyle = C.water;
  ctx.fillRect(x, y, wide, high * left);
  ctx.strokeStyle = C.edge;
  ctx.lineWidth = 0.03;
  ctx.strokeRect(x, y, wide, high);
}

/** Over the cans: what is left in them, the drops, and where those burst. */
export function paintWater(ctx: Ctx, game: Game, pose: Pose): void {
  const { cans } = game;
  if (!cans) return;
  for (const { piece, left, of } of cans.cans) {
    if (left === of || !piece.body.isActive() || game.fires?.isBurnt(piece.body)) continue;
    const item = game.pieces.find((p) => p.body === piece.body);
    if (!item) continue;
    const p = game.pose(item, pose);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    if (item.def.faces === 'left') ctx.scale(-1, 1);
    windowOn(ctx, item.def, left / of);
    ctx.restore();
  }
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const { at, prev } of cans.drops) {
    ctx.moveTo(...at);
    ctx.lineTo(at[0] - (at[0] - prev[0]) * 1.4, at[1] - (at[1] - prev[1]) * 1.4 + 0.02);
  }
  ctx.strokeStyle = C.waterEdge;
  ctx.lineWidth = 0.13;
  ctx.stroke();
  ctx.strokeStyle = C.waterLight;
  ctx.lineWidth = 0.075;
  ctx.stroke();
  for (const { at, step } of cans.splashes) {
    const t = (cans.steps - step) / SPLASHES;
    if (t >= 1) continue;
    ctx.globalAlpha = 1 - t;
    ctx.fillStyle = C.waterLight;
    ctx.strokeStyle = C.waterEdge;
    ctx.lineWidth = 0.02;
    for (const side of [-1, -0.4, 0.4, 1]) {
      ctx.beginPath();
      ctx.arc(at[0] + side * 0.32 * t, at[1] + (0.3 - 0.12 * Math.abs(side)) * 4 * t * (1 - t) * 0.8, 0.035, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

/** A drop with its tip up: full, or only an outline with a dash through it where there is none. For pots. */
export function paintDropSign(ctx: Ctx, x: number, y: number, r: number, full: boolean): void {
  ctx.beginPath();
  ctx.moveTo(x, y + 1.35 * r);
  ctx.bezierCurveTo(x + 0.2 * r, y + 0.75 * r, x + 0.95 * r, y + 0.35 * r, x + 0.85 * r, y - 0.3 * r);
  ctx.bezierCurveTo(x + 0.75 * r, y - 1.15 * r, x - 0.75 * r, y - 1.15 * r, x - 0.85 * r, y - 0.3 * r);
  ctx.bezierCurveTo(x - 0.95 * r, y + 0.35 * r, x - 0.2 * r, y + 0.75 * r, x, y + 1.35 * r);
  ctx.fillStyle = full ? C.water : P.cream;
  ctx.fill();
  ctx.strokeStyle = C.waterEdge;
  ctx.lineWidth = 0.03;
  ctx.setLineDash(full ? [] : [0.05, 0.045]);
  ctx.stroke();
  ctx.setLineDash([]);
}
