import type { Rect } from '../types';

/**
 * Upside-down zones. They have to say "up is down here" on a board where nothing moves yet: arrows that all point up, and a top
 * edge with waves in it, as that is where things come to float. Goals are cream with red dashes, water is blue and has its
 * waves at the top as well, but no zone of water has arrows.
 */
const DAY = { tint: 'rgba(122, 74, 190, 0.2)', deep: 'rgba(122, 74, 190, 0.06)', halo: 'rgba(255, 250, 240, 0.75)', line: '#5a2f9c', arrow: 'rgba(90, 47, 156, 0.62)' };
/** On the dark of a night level, which hides the tint. */
const NIGHT = { ...DAY, tint: 'rgba(188, 150, 255, 0.12)', deep: 'rgba(188, 150, 255, 0.04)', halo: 'rgba(13, 17, 46, 0.5)', line: 'rgba(206, 178, 255, 0.85)', arrow: 'rgba(206, 178, 255, 0.55)' };

/** Between two arrows, across and up (m), and half the width of one. */
const ACROSS = 1.25;
const UP = 1.3;
const ARM = 0.24;
const WAVE = 0.62;
const EDGE = 0.07;

type Ctx = CanvasRenderingContext2D;

export function paintUpside(ctx: Ctx, zones: Rect[], night = false): void {
  const look = night ? NIGHT : DAY;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const { x, y, w, h } of zones) {
    const tint = ctx.createLinearGradient(0, y, 0, y + h);
    tint.addColorStop(0, look.deep);
    tint.addColorStop(1, look.tint);
    ctx.fillStyle = tint;
    ctx.fillRect(x, y, w, h);

    ctx.beginPath();
    for (const [ax, ay] of arrows(w, h)) {
      ctx.moveTo(x + ax - ARM, y + ay - ARM * 0.8);
      ctx.lineTo(x + ax, y + ay);
      ctx.lineTo(x + ax + ARM, y + ay - ARM * 0.8);
      ctx.moveTo(x + ax, y + ay);
      ctx.lineTo(x + ax, y + ay - ARM * 2.1);
    }
    twice(ctx, look.halo, look.arrow, 0.08);

    // Inside the edge all round, so that a zone as wide as the board shows its sides as well.
    const [x0, x1, y0, top] = [x + EDGE, x + w - EDGE, y + EDGE, y + h - EDGE];
    ctx.setLineDash([0.02, 0.26]);
    ctx.beginPath();
    ctx.moveTo(x0, top);
    ctx.lineTo(x0, y0);
    ctx.lineTo(x1, y0);
    ctx.lineTo(x1, top);
    twice(ctx, look.halo, look.line, 0.11);
    ctx.setLineDash([]);

    const n = Math.max(1, Math.round((x1 - x0) / WAVE));
    const step = (x1 - x0) / n;
    ctx.beginPath();
    ctx.moveTo(x0, top);
    for (let i = 0; i < n; i++) ctx.quadraticCurveTo(x0 + (i + 0.5) * step, top - 0.24, x0 + (i + 1) * step, top);
    twice(ctx, look.halo, look.line, 0.08);
  }
  ctx.restore();
}

/** Where the tips of the arrows go, measured from the bottom left of a zone: in rows, every other one half a step along. */
function arrows(w: number, h: number): Array<[number, number]> {
  const rows = Math.max(1, Math.floor((h - 0.25) / UP));
  const most = Math.max(1, Math.floor((w - 0.2) / ACROSS));
  return Array.from({ length: rows }, (_, r) => {
    const n = r % 2 && most > 1 ? most - 1 : most;
    return Array.from({ length: n }, (_, i): [number, number] => [w / 2 + (i - (n - 1) / 2) * ACROSS, h / 2 + 0.22 + (r - (rows - 1) / 2) * UP]);
  }).flat();
}

function twice(ctx: Ctx, halo: string, color: string, width: number): void {
  ctx.strokeStyle = halo;
  ctx.lineWidth = width + 0.06;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}
