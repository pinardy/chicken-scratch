import { BOARD_W, type Vec } from '../types';
import { FLOOR_BAND, TAU } from './theme';

const D = {
  dusk: 'rgb(118, 134, 196)',
  moon: '#fdf6dc',
  moonSpot: '#e6dcb8',
  glow: '255, 246, 205',
  star: '#fff9e0',
};

/** Just over the sun, so as to hide it. */
export const MOON_R = 0.62;

/** The farmyard after sunset. Where the sun was is the moon. */
export function paintDusk(ctx: CanvasRenderingContext2D, height: number, [x, y]: Vec): void {
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = D.dusk;
  ctx.fillRect(0, -FLOOR_BAND, BOARD_W, height + FLOOR_BAND);
  ctx.restore();
  // Always the same ones, a bit all over the place.
  for (let i = 0; i < 46; i++) {
    const [sx, sy] = [(i * 0.618034 * BOARD_W) % BOARD_W, 4.2 + ((i * 0.754878) % 1) * (height - 4.4)];
    if (Math.hypot(sx - x, sy - y) < 1.1) continue;
    ctx.beginPath();
    ctx.arc(sx, sy, 0.022 + 0.012 * (i % 3), 0, TAU);
    ctx.fillStyle = D.star;
    ctx.fill();
  }
  const halo = ctx.createRadialGradient(x, y, 0.5, x, y, 2.4);
  halo.addColorStop(0, `rgba(${D.glow}, 0.45)`);
  halo.addColorStop(1, `rgba(${D.glow}, 0)`);
  ctx.fillStyle = halo;
  ctx.fillRect(x - 2.4, y - 2.4, 4.8, 4.8);
  disc(ctx, x, y, MOON_R, D.moon);
  for (const [dx, dy, r] of [[-0.2, 0.16, 0.13], [0.22, 0.02, 0.09], [-0.02, -0.28, 0.1], [0.24, 0.32, 0.06]]) disc(ctx, x + dx, y + dy, r, D.moonSpot);
}

export function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string | CanvasGradient): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}
