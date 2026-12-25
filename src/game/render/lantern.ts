import type { PieceDef } from '../types';
import { TAU } from './theme';

const L = {
  brass: '#c8922e',
  brassDark: '#6e4a12',
  brassLight: '#f2cf6b',
  glass: '#fff3c4',
  flame: '#ff9f2e',
};

/** A barn lantern: a brass cap with a ring, a foot, and a flame behind glass. As solid as it looks. Returns the colour of its edge. */
export function paintLantern(ctx: CanvasRenderingContext2D, def: PieceDef): string {
  ctx.fillStyle = L.brass;
  ctx.fill();
  ctx.clip();
  if (def.shape.kind !== 'box') return L.brassDark;
  const { w, h } = def.shape;
  // Up in the cap is a handle, folded down.
  ctx.fillStyle = L.brassLight;
  ctx.fillRect(-w / 2, h * 0.5 - h * 0.06, w, h * 0.06);
  ctx.beginPath();
  ctx.arc(0, h * 0.34, Math.min(w, h) * 0.13, 0, TAU);
  ctx.strokeStyle = L.brassDark;
  ctx.lineWidth = Math.min(w, h) * 0.07;
  ctx.stroke();
  const [gw, gh] = [w * 0.76, h * 0.54];
  const gy = -h * 0.33;
  ctx.beginPath();
  ctx.roundRect(-gw / 2, gy, gw, gh, Math.min(gw, gh) * 0.22);
  ctx.fillStyle = L.glass;
  ctx.fill();
  ctx.strokeStyle = L.brassDark;
  ctx.lineWidth = 0.035;
  ctx.stroke();
  const flame = (k: number, fill: string) => {
    const [fw, fh] = [Math.min(gw, gh) * 0.3 * k, gh * 0.74 * k];
    ctx.beginPath();
    ctx.moveTo(0, gy + gh * 0.1 + fh);
    ctx.bezierCurveTo(fw * 0.4, gy + gh * 0.1 + fh * 0.62, fw, gy + gh * 0.1 + fh * 0.4, fw, gy + gh * 0.1 + fh * 0.28);
    ctx.bezierCurveTo(fw, gy + gh * 0.06, -fw, gy + gh * 0.06, -fw, gy + gh * 0.1 + fh * 0.28);
    ctx.bezierCurveTo(-fw, gy + gh * 0.1 + fh * 0.4, -fw * 0.4, gy + gh * 0.1 + fh * 0.62, 0, gy + gh * 0.1 + fh);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  flame(1, L.flame);
  flame(0.55, '#ffe58f');
  // The wires that keep the glass from knocks.
  ctx.beginPath();
  for (const x of [-gw * 0.27, gw * 0.27]) {
    ctx.moveTo(x, gy);
    ctx.lineTo(x, gy + gh);
  }
  ctx.lineWidth = 0.025;
  ctx.stroke();
  return L.brassDark;
}

/** Over a lantern that the water has put out: the glass gone dark. */
export function snuff(ctx: CanvasRenderingContext2D, def: PieceDef): void {
  if (def.shape.kind !== 'box') return;
  const { w, h } = def.shape;
  const [gw, gh] = [w * 0.76, h * 0.54];
  ctx.beginPath();
  ctx.roundRect(-gw / 2, -h * 0.33, gw, gh, Math.min(gw, gh) * 0.22);
  ctx.fillStyle = '#3f5564';
  ctx.fill();
  ctx.strokeStyle = L.brassDark;
  ctx.lineWidth = 0.035;
  ctx.stroke();
  // What is left of the wick, and a glint.
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.28);
  ctx.lineTo(0, -h * 0.17);
  ctx.moveTo(-gw * 0.28, h * 0.02);
  ctx.lineTo(-gw * 0.12, h * 0.13);
  ctx.strokeStyle = '#a9c3d0';
  ctx.stroke();
}
