import type { PieceDef } from '../types';
import { TAU } from './theme';

/** Batteries, light bulbs, and the sign on whatever needs power. All of it can be told apart by shape as well as by colour. */
const E = {
  case: '#37424e',
  caseLight: '#566472',
  caseEdge: '#151a1f',
  cap: '#d88a4e',
  capLight: '#ffd9b0',
  label: '#fff1d6',
  bolt: '#c4473a',
  panel: '#33465f',
  panelOn: '#ffb937',
  panelEdge: '#17202e',
  glass: '#8a9caf',
  glassOn: '#fffbe0',
  wire: '#41505f',
  wireOn: '#e8752a',
  thread: '#c9d2d8',
  threadDark: '#76838d',
  ray: '#fff6c4',
  plug: '#2b1a12',
  plate: '#fff1d6',
  plateOn: '#ffd23e',
};

type Ctx = CanvasRenderingContext2D;

/** Called with the silhouette as the current path, like the painters in pieces.ts. Returns the edge colour. */
export function paintBattery(ctx: Ctx, { shape }: PieceDef): string {
  ctx.fillStyle = E.case;
  ctx.fill();
  ctx.clip();
  if (shape.kind !== 'box') return E.caseEdge;
  // Work in a frame where it lies on its side, the plus to the right.
  if (shape.h > shape.w) ctx.rotate(Math.PI / 2);
  const [w, h] = [Math.max(shape.w, shape.h), Math.min(shape.w, shape.h)];
  const cap = w * 0.24;
  ctx.fillStyle = E.caseLight;
  ctx.fillRect(-w / 2, h * 0.22, w, h * 0.13);
  ctx.fillStyle = E.cap;
  ctx.fillRect(w / 2 - cap, -h / 2, cap, h);
  ctx.fillStyle = E.capLight;
  ctx.fillRect(w / 2 - cap, h * 0.22, cap, h * 0.13);
  const long = w - 2 * cap;
  ctx.fillStyle = E.label;
  ctx.fillRect(-long / 2, -h / 2, long, h);
  ctx.fillStyle = E.caseEdge;
  for (const x of [-long / 2, long / 2]) ctx.fillRect(x - 0.02, -h / 2, 0.04, h);
  boltPath(ctx, Math.min(h * 0.42, long * 0.5));
  ctx.fillStyle = E.bolt;
  ctx.fill();
  const arm = Math.min(cap * 0.3, h * 0.2);
  const at = w / 2 - cap / 2;
  ctx.beginPath();
  ctx.moveTo(-at - arm, 0);
  ctx.lineTo(-at + arm, 0);
  ctx.strokeStyle = E.label;
  ctx.lineWidth = arm * 0.55;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(at - arm, 0);
  ctx.lineTo(at + arm, 0);
  ctx.moveTo(at, -arm);
  ctx.lineTo(at, arm);
  ctx.strokeStyle = E.caseEdge;
  ctx.stroke();
  return E.caseEdge;
}

/** The same for a bulb in its box, on or off. */
export function paintBulb(ctx: Ctx, { shape }: PieceDef, on = false): string {
  ctx.fillStyle = on ? E.panelOn : E.panel;
  ctx.fill();
  ctx.clip();
  if (shape.kind !== 'box') return E.panelEdge;
  const { w, h } = shape;
  // As big as fits, with its thread at the bottom.
  const k = Math.min(w / 0.6, h / 0.8);
  ctx.scale(k, k);
  if (on) {
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      ctx.moveTo(0.27 * Math.cos(a), 0.07 + 0.27 * Math.sin(a));
      ctx.lineTo(Math.cos(a), 0.07 + Math.sin(a));
    }
    ctx.strokeStyle = E.ray;
    ctx.lineWidth = 0.055;
    ctx.stroke();
  }
  ctx.fillStyle = E.thread;
  ctx.fillRect(-0.1, -0.36, 0.2, 0.22);
  ctx.beginPath();
  for (const y of [-0.3, -0.24, -0.18]) {
    ctx.moveTo(-0.1, y);
    ctx.lineTo(0.1, y + 0.025);
  }
  ctx.strokeStyle = E.threadDark;
  ctx.lineWidth = 0.025;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0.1, 0.215, -0.32 * Math.PI, 1.32 * Math.PI);
  ctx.lineTo(-0.09, -0.15);
  ctx.lineTo(0.09, -0.15);
  ctx.closePath();
  ctx.fillStyle = on ? E.glassOn : E.glass;
  ctx.fill();
  ctx.strokeStyle = E.panelEdge;
  ctx.lineWidth = 0.035;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-0.05, -0.13);
  ctx.lineTo(-0.09, 0.09);
  ctx.lineTo(-0.03, 0.03);
  ctx.lineTo(0, 0.12);
  ctx.lineTo(0.03, 0.03);
  ctx.lineTo(0.09, 0.09);
  ctx.lineTo(0.05, -0.13);
  ctx.strokeStyle = on ? E.wireOn : E.wire;
  ctx.lineWidth = on ? 0.045 : 0.025;
  ctx.stroke();
  if (!on) {
    ctx.beginPath();
    ctx.arc(0, 0.1, 0.15, 0.6 * Math.PI, 0.85 * Math.PI);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 0.035;
    ctx.stroke();
  }
  return E.panelEdge;
}

/** On whatever needs power: a pale plate with a plug while it has none, a bright one with a flash of lightning while it does. */
export function paintSocket(ctx: Ctx, x: number, y: number, r: number, on: boolean): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, r - 0.0175, 0, TAU);
  ctx.fillStyle = on ? E.plateOn : E.plate;
  ctx.fill();
  ctx.strokeStyle = E.plug;
  ctx.lineWidth = 0.035;
  ctx.stroke();
  ctx.fillStyle = ctx.strokeStyle = E.plug;
  if (on) {
    boltPath(ctx, r * 0.74);
    ctx.fill();
  } else {
    // Prongs up, cord down.
    ctx.lineCap = 'butt';
    ctx.lineWidth = r * 0.17;
    ctx.beginPath();
    for (const side of [-1, 1]) {
      ctx.moveTo(side * r * 0.24, r * 0.66);
      ctx.lineTo(side * r * 0.24, r * 0.1);
    }
    ctx.moveTo(0, -r * 0.2);
    ctx.lineTo(0, -r * 0.74);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.46, r * 0.24);
    ctx.lineTo(r * 0.46, r * 0.24);
    ctx.lineTo(r * 0.46, -r * 0.02);
    ctx.arc(0, -r * 0.02, r * 0.46, 0, Math.PI, true);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** A flash of lightning, `r` up and `r` down from here. */
export function boltPath(ctx: Ctx, r: number): void {
  ctx.beginPath();
  ctx.moveTo(0.22 * r, r);
  ctx.lineTo(-0.58 * r, -0.12 * r);
  ctx.lineTo(-0.08 * r, -0.12 * r);
  ctx.lineTo(-0.22 * r, -r);
  ctx.lineTo(0.58 * r, 0.18 * r);
  ctx.lineTo(0.06 * r, 0.18 * r);
  ctx.closePath();
}
