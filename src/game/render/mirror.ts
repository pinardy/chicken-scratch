import { MIRROR_X, across, reflect } from '../mirror';
import type { Vec } from '../types';
import { FLOOR_BAND, P, TAU } from './theme';

/**
 * The mirror: a tall sheet of glass in a gilt frame. It has no dark edge and throws no shadow, and the farmyard shows through, so that
 * it reads as something that things go past and not as a wall.
 */
const M = {
  glass: 'rgba(226, 243, 252, 0.5)',
  sheen: 'rgba(255, 255, 255, 0.75)',
  rim: 'rgba(255, 252, 240, 0.9)',
  line: 'rgba(120, 128, 150, 0.6)',
  glint: 'rgba(255, 255, 255, 0.95)',
  night: 'rgba(196, 216, 252, 0.75)',
};

const HALF_W = 0.17;
/** From one pair of glints to the next (m). */
const GLINTS = 2.3;

export function paintMirror(ctx: CanvasRenderingContext2D, height: number): void {
  const x = MIRROR_X;
  ctx.save();
  ctx.lineCap = 'round';
  const glass = ctx.createLinearGradient(x - HALF_W, 0, x + HALF_W, 0);
  glass.addColorStop(0, M.glass);
  glass.addColorStop(0.45, M.sheen);
  glass.addColorStop(1, M.glass);
  ctx.fillStyle = glass;
  ctx.fillRect(x - HALF_W, 0, 2 * HALF_W, height);
  for (const side of [-1, 1]) {
    bar(ctx, x + side * HALF_W, height, M.line, 0.08);
    bar(ctx, x + side * HALF_W, height, M.rim, 0.045);
  }
  paintGlints(ctx, height, M.glint);
  // The foot stands in the grass, below where things come to rest, and the crest hangs from the top.
  gilt(ctx, () => {
    ctx.moveTo(x - 0.62, -FLOOR_BAND * 0.72);
    ctx.quadraticCurveTo(x - 0.5, -0.06, x - HALF_W - 0.03, -0.03);
    ctx.lineTo(x + HALF_W + 0.03, -0.03);
    ctx.quadraticCurveTo(x + 0.5, -0.06, x + 0.62, -FLOOR_BAND * 0.72);
    ctx.closePath();
  });
  gilt(ctx, () => {
    ctx.moveTo(x - 0.46, height);
    ctx.bezierCurveTo(x - 0.44, height - 0.34, x - 0.22, height - 0.2, x, height - 0.5);
    ctx.bezierCurveTo(x + 0.22, height - 0.2, x + 0.44, height - 0.34, x + 0.46, height);
    ctx.closePath();
  });
  ctx.restore();
}

/** At night: just the glint of it. */
export function paintNightMirror(ctx: CanvasRenderingContext2D, height: number): void {
  for (const side of [-1, 1]) bar(ctx, MIRROR_X + side * HALF_W, height, M.night, 0.045);
  paintGlints(ctx, height, M.night);
}

function bar(ctx: CanvasRenderingContext2D, x: number, height: number, color: string, width: number): void {
  ctx.beginPath();
  ctx.moveTo(x, 0.04);
  ctx.lineTo(x, height);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function paintGlints(ctx: CanvasRenderingContext2D, height: number, color: string): void {
  ctx.beginPath();
  for (let y = 1.1; y < height - 0.8; y += GLINTS) {
    for (const [from, to, d] of [[-0.09, 0.09, 0], [-0.09, 0.04, 0.17]]) {
      ctx.moveTo(MIRROR_X + from, y - d - 0.14);
      ctx.lineTo(MIRROR_X + to, y - d - 0.14 + (to - from) * 1.6);
    }
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.05;
  ctx.stroke();
}

function gilt(ctx: CanvasRenderingContext2D, path: () => void): void {
  ctx.beginPath();
  path();
  ctx.fillStyle = P.straw;
  ctx.fill();
  ctx.strokeStyle = P.strawDeep;
  ctx.lineWidth = 0.05;
  ctx.stroke();
}

/** What is on the canvas already, once more for the other side. */
export function copyAcross(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement): void {
  ctx.setTransform(-1, 0, 0, 1, canvas.width, 0);
  ctx.drawImage(canvas, 0, 0);
}

/** Where the line and its reflection have to stop: a ring round the end that has something in its way, and dashes to where the pointer is. */
export function paintStop(ctx: CanvasRenderingContext2D, tip: Vec, wanted: Vec | null, twin: boolean, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.05;
  if (wanted) {
    ctx.setLineDash([0.12, 0.14]);
    for (const line of twin ? [[tip, wanted], reflect([tip, wanted])] : [[tip, wanted]]) {
      ctx.beginPath();
      ctx.moveTo(...line[0]);
      ctx.lineTo(...line[1]);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  ctx.beginPath();
  ctx.arc(...(twin ? across(tip) : tip), 0.2, 0, TAU);
  ctx.lineWidth = 0.06;
  ctx.stroke();
  if (!twin) return;
  // The eye is on the pointer, so what holds things up over there has to stand out a bit more.
  ctx.beginPath();
  ctx.arc(...across(tip), 0.42, 0, TAU);
  ctx.stroke();
}
