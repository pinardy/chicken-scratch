import { BOARD_W } from '../types';

/**
 * What the harvest festival adds to the farmyard in autumn (season.ts has the pumpkins and the sheaves): bunting across the sky. It
 * is part of the backdrop, painted once, and as pale as the rest of it, as nothing in there is solid.
 */
const FLAGS = ['#eeb0a0', '#f8e3a4', '#b5d0b0', '#f7f1e4', '#a9c8d8'];

/** Each string hangs from the top of the board: from here, to here, both as depths below the top, and by so much in the middle. */
const STRINGS = [
  { from: 0.15, to: 0.75, sag: 0.95 },
  { from: 1.35, to: 0.25, sag: 0.8 },
];
const FLAGS_EACH = 17;

export function paintFestival(ctx: CanvasRenderingContext2D, height: number): void {
  ctx.lineCap = 'round';
  STRINGS.forEach(({ from, to, sag }, n) => {
    const y = (t: number) => height - from - (to - from) * t - 4 * sag * t * (1 - t);
    ctx.strokeStyle = 'rgba(150, 118, 92, 0.45)';
    ctx.lineWidth = 0.03;
    ctx.beginPath();
    ctx.moveTo(0, y(0));
    for (let i = 1; i <= 24; i++) ctx.lineTo((i / 24) * BOARD_W, y(i / 24));
    ctx.stroke();
    FLAGS.forEach((colour, k) => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      for (let i = (k + n * 2) % FLAGS.length; i < FLAGS_EACH; i += FLAGS.length) {
        const [a, b] = [(i + 0.2) / FLAGS_EACH, (i + 0.8) / FLAGS_EACH];
        ctx.moveTo(a * BOARD_W, y(a));
        ctx.lineTo(b * BOARD_W, y(b));
        ctx.lineTo(((a + b) / 2) * BOARD_W, y((a + b) / 2) - 0.4);
        ctx.closePath();
      }
      ctx.fill();
    });
  });
}
