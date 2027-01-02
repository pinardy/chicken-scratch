import { BOARD_W } from '../types';
import { TAU, strokeMark, type Overlay } from './theme';

/** Round the thing the arrow keys have got to, with a tool in hand (components/pickByKeys.ts): four corners, like a viewfinder. */
export function paintKeyMark(ctx: CanvasRenderingContext2D, { keyed }: Overlay): void {
  const mark = keyed?.();
  if (!mark) return;
  const {
    at: [x, y],
    r,
  } = mark;
  // Not out of sight on a wide pond, and not smaller than a finger on a small thing.
  const reach = Math.min(BOARD_W / 2 - 0.2, Math.max(0.5, r) + 0.24);
  ctx.save();
  ctx.setLineDash([]);
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) * TAU) / 4;
    ctx.moveTo(x + reach * Math.cos(a - 0.38), y + reach * Math.sin(a - 0.38));
    ctx.arc(x, y, reach, a - 0.38, a + 0.38);
  }
  strokeMark(ctx, 0.12);
  ctx.restore();
}
