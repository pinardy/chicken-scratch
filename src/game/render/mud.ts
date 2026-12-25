import type { Game } from '../engine';
import { SPLAT_TIME, type Splat } from '../mud';
import type { Rect } from '../types';
import { TAU } from './theme';

/**
 * Mud, in two sheets like the ponds (pond.ts). Where water is blue, clear and glinting, mud is brown, matt and lumpy:
 * a thick skin with folds and burst bubbles, that hides more of what has gone into it.
 */
const M = {
  top: '#7d5836',
  low: '#4b3120',
  fold: 'rgba(43, 26, 18, 0.34)',
  stone: '#8d6f4e',
  front: 'rgba(98, 66, 40, 0.5)',
  skin: '#94693f',
  skinEdge: '#3a2418',
  bubble: '#a87c50',
};

/** The deep mud. Goal markings are painted on top of this. */
export function paintMudBack(ctx: CanvasRenderingContext2D, mud: Rect[]): void {
  for (const { x, y, w, h } of mud) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    const deep = ctx.createLinearGradient(0, y + h, 0, y);
    deep.addColorStop(0, M.top);
    deep.addColorStop(1, M.low);
    ctx.fillStyle = deep;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = M.stone;
    ctx.beginPath();
    for (let i = 0; i * 0.9 < w; i++) {
      const at = [x + 0.4 + i * 0.9 + 0.25 * Math.sin(i * 3.7), y + h * (0.3 + 0.22 * Math.sin(i * 2.3))];
      ctx.moveTo(at[0] + 0.1, at[1]);
      ctx.ellipse(at[0], at[1], 0.1, 0.06, 0.4 * Math.sin(i), 0, TAU);
    }
    ctx.fill();
    ctx.restore();
  }
}

/** The near sheet, with the skin on top. Nothing in it moves by itself: mud is only stirred by what falls in. */
export function paintMudFront(ctx: CanvasRenderingContext2D, { mud }: Game): void {
  if (!mud) return;
  for (const { x, y, w, h } of mud.mud) {
    const top = y + h;
    const n = Math.max(2, Math.round(w / 0.15));
    const lumps = (px: number) => 0.035 * Math.sin(px * 2.7) + 0.025 * Math.sin(px * 6.1 + 1);
    // Straight at the ends, so it joins up with the banks.
    const skin = (i: number): [number, number] => [x + (i * w) / n, top - 0.04 + (i && i < n ? lumps(x + (i * w) / n) : 0)];
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let i = 0; i <= n; i++) ctx.lineTo(...skin(i));
    ctx.lineTo(x + w, y);
    ctx.closePath();
    ctx.fillStyle = M.front;
    ctx.fill();
    ctx.clip();

    // Thick folds, sagging where the glints are on water.
    ctx.beginPath();
    for (let i = 0; i * 1.1 + 0.5 < w; i++) {
      const [fx, fy] = [x + 0.6 + i * 1.1, top - 0.38 - 0.34 * (i % 3)];
      if (fy < y + 0.1) continue;
      ctx.moveTo(fx - 0.32, fy + 0.05);
      ctx.quadraticCurveTo(fx, fy - 0.12, fx + 0.32, fy + 0.05);
    }
    ctx.strokeStyle = M.fold;
    ctx.lineWidth = 0.07;
    ctx.stroke();

    // The skin hangs down in blobs.
    ctx.beginPath();
    ctx.moveTo(...skin(0));
    for (let i = 1; i <= n; i++) ctx.lineTo(...skin(i));
    for (let i = n; i > 0; i--) {
      const [x1, y1] = skin(i);
      const [x0] = skin(i - 1);
      const drip = 0.13 + 0.09 * Math.max(0, Math.sin(i * 1.9)) + 0.06 * Math.sin(i * 0.7);
      ctx.quadraticCurveTo((x0 + x1) / 2, y1 - drip * 1.5, x0, y1 - 0.1);
    }
    ctx.closePath();
    ctx.fillStyle = M.skin;
    ctx.fill();
    ctx.strokeStyle = M.skinEdge;
    ctx.lineWidth = 0.035;
    ctx.stroke();
    ctx.restore();

    for (let i = 0; i * 1.45 + 0.7 < w - 0.2; i++) {
      const bx = x + 0.7 + i * 1.45 + 0.2 * Math.sin(i * 2.9);
      const r = 0.09 + 0.035 * Math.sin(i * 1.7);
      paintBubble(ctx, bx, top - 0.05 + lumps(bx), r);
    }
  }
  for (const s of mud.splats) paintSplat(ctx, s, mud.time - s.time);
}

/** Half a bubble, sitting on the skin. */
function paintBubble(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI);
  ctx.closePath();
  ctx.fillStyle = M.bubble;
  ctx.fill();
  ctx.strokeStyle = M.skinEdge;
  ctx.lineWidth = 0.035;
  ctx.stroke();
}

/** Blobs thrown up where something went in: fewer and fatter than drops of water, and they fall back sooner. */
function paintSplat(ctx: CanvasRenderingContext2D, { at, half, size }: Splat, t: number): void {
  if (t > SPLAT_TIME) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, (SPLAT_TIME - t) * 5);
  ctx.beginPath();
  const n = 5 + Math.round(size * 2);
  for (let i = 0; i < n; i++) {
    const side = (i / (n - 1)) * 2 - 1;
    const up = (1.5 + 1.6 * size) * (1 - 0.4 * Math.abs(side)) * (i % 2 ? 0.75 : 1);
    const x = at[0] + side * (half + 1.3 * t * (0.4 + size));
    const y = at[1] + up * t - 5 * t * t;
    if (y < at[1] - 0.05) continue;
    const r = 0.07 + 0.06 * size * (i % 3 === 0 ? 1 : 0.5);
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, TAU);
  }
  ctx.strokeStyle = M.skinEdge;
  ctx.lineWidth = 0.06;
  ctx.stroke();
  ctx.fillStyle = M.skin;
  ctx.fill();
  ctx.restore();
}
