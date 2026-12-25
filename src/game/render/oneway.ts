import type { PieceDef } from '../types';
import { P } from './theme';

/**
 * One-way platforms. The side that carries is a dark plank, as on any shelf, and the side that lets things through is pale,
 * broken up and full of chevrons that point the way. The larger ones in the air below it are as faint as the rest of the scenery, as
 * nothing there is solid.
 */
const O = {
  slats: '#fbe7c6',
  mark: '#5a3421',
  air: 'rgba(255, 252, 240, 0.8)',
  airEdge: 'rgba(90, 52, 33, 0.35)',
};

type Ctx = CanvasRenderingContext2D;

/** Side by side along the platform, as many as fit, pointing up: their tips are at `y`. */
function chevrons(ctx: Ctx, w: number, y: number, size: number, gap: number): void {
  const n = Math.max(1, Math.floor(w / gap));
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * (w / n);
    ctx.moveTo(x - size, y - size * 0.8);
    ctx.lineTo(x, y);
    ctx.lineTo(x + size, y - size * 0.8);
  }
}

/** In the piece's own frame. */
export function paintOneway(ctx: Ctx, def: PieceDef): void {
  if (def.shape.kind !== 'box') return;
  const { w, h } = def.shape;
  const [x0, y0] = [-w / 2, -h / 2];
  const plank = Math.min(0.12, 0.45 * h);
  const open = h - plank;

  // The way through, in the air below.
  ctx.beginPath();
  chevrons(ctx, w, y0 - 0.12, 0.13, 0.75);
  ctx.lineWidth = 0.13;
  ctx.strokeStyle = O.airEdge;
  ctx.stroke();
  ctx.lineWidth = 0.065;
  ctx.strokeStyle = O.air;
  ctx.stroke();

  // Laths with gaps between them, each with a chevron on it.
  const n = Math.max(1, Math.round(w / 0.375));
  const step = w / n;
  ctx.fillStyle = O.slats;
  for (let i = 0; i < n; i++) ctx.fillRect(x0 + i * step + 0.035, y0, step - 0.07, open);
  ctx.beginPath();
  chevrons(ctx, w, y0 + open * 0.86, Math.min(0.09, open * 0.75), step * 0.999);
  ctx.strokeStyle = O.mark;
  ctx.lineWidth = 0.035;
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.beginPath();
  for (let i = 0; i < n; i++) ctx.rect(x0 + i * step + 0.045, y0 + 0.01, step - 0.09, open);
  ctx.lineWidth = 0.02;
  ctx.stroke();

  // And the plank that carries.
  ctx.fillStyle = P.timber;
  ctx.fillRect(x0, y0 + open, w, plank);
  ctx.fillStyle = 'rgba(255, 246, 227, 0.4)';
  ctx.fillRect(x0 + 0.03, h / 2 - 0.035, w - 0.06, 0.02);
  ctx.strokeStyle = P.timberEdge;
  ctx.lineWidth = 0.03;
  ctx.strokeRect(x0 + 0.015, y0 + open, w - 0.03, plank - 0.015);
  ctx.lineCap = 'round';
}

/** For the outline at night, when there is nothing else to tell the sides by. */
export function onewayMarks(ctx: Ctx, def: PieceDef): void {
  if (def.shape.kind === 'box') chevrons(ctx, def.shape.w, -def.shape.h / 2 - 0.1, 0.11, 0.75);
}
