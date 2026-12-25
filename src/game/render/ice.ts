import type { Pose } from '../engine';
import type { PieceDef, Vec } from '../types';

/**
 * Icy roofs and shelves, in the colours of ice ink: deep blue ice under a pale crust that hangs down in icicles, with a
 * couple of glints across. The crust is on whatever faces up, so it can be told which way is up without colour as well.
 * All of it is inside the outline, as that is what collides.
 */
const ICE = { deep: '#6fb7d6', crust: '#d9f2fc', glint: 'rgba(255, 255, 255, 0.95)', edge: '#1d5a80' };

/** Metres of crust, of icicle below it at the most, and from one icicle to the next. */
const CRUST = 0.1;
const DRIP = 0.34;
const EVERY = 0.24;
/** Lengths of the icicles, over and over. */
const LONG = [0.55, 1, 0.4, 0.8, 0.3, 0.65];

function outline(def: PieceDef): Vec[] {
  const s = def.shape;
  if (s.kind === 'poly') return s.points;
  if (s.kind !== 'box') return [];
  const [x, y] = [s.w / 2, s.h / 2];
  return [[-x, -y], [x, -y], [x, y], [-x, y]];
}

/** Called in the piece's own frame. `path` traces its outline. */
export function paintIce(ctx: CanvasRenderingContext2D, def: PieceDef, pose: Pose, path: () => void): void {
  const pts = outline(def);
  // Which way is down, as the piece sees it.
  const down: Vec = [-Math.sin(pose.a), -Math.cos(pose.a)];
  const area = pts.reduce((sum, [x, y], i) => {
    const [u, v] = pts[(i + 1) % pts.length];
    return sum + x * v - u * y;
  }, 0);
  const thick = def.shape.kind === 'box' ? Math.min(def.shape.w, def.shape.h) : 1;

  ctx.save();
  path();
  ctx.fillStyle = ICE.deep;
  ctx.fill();
  ctx.clip();

  ctx.fillStyle = ICE.crust;
  ctx.beginPath();
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const along: Vec = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    // Out of the piece, whichever way round its corners go.
    const side = Math.sign(area);
    const facesUp = -(along[1] * side * down[0] - along[0] * side * down[1]);
    if (facesUp < 0.2) return;
    const crust = Math.min(CRUST, thick * 0.36);
    const drip = Math.min(DRIP, thick * 0.5);
    const at = (d: number, sink: number): Vec => [a[0] + along[0] * d + down[0] * sink, a[1] + along[1] * d + down[1] * sink];
    ctx.moveTo(...at(0, 0));
    ctx.lineTo(...at(0, crust));
    const n = Math.max(1, Math.round(long / EVERY));
    for (let k = 0; k < n; k++) {
      const d = (k / n) * long;
      const step = long / n;
      ctx.lineTo(...at(d + step * 0.12, crust));
      ctx.lineTo(...at(d + step * 0.5, crust + drip * LONG[k % LONG.length]));
      ctx.lineTo(...at(d + step * 0.88, crust));
    }
    ctx.lineTo(...at(long, crust));
    ctx.lineTo(...at(long, 0));
    ctx.closePath();
  });
  ctx.fill();

  // Glints: pairs of slanting strokes, as on a window pane.
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const wide = x1 - x0 >= y1 - y0;
  const span = wide ? x1 - x0 : y1 - y0;
  const reach = Math.min(0.5, (wide ? y1 - y0 : x1 - x0) / 2);
  ctx.strokeStyle = ICE.glint;
  ctx.lineCap = 'butt';
  const pairs = Math.max(1, Math.round(span / 1.5));
  for (const [off, width] of [[0, 0.075], [0.15, 0.035]]) {
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let i = 0; i < pairs; i++) {
      const c = (i + 0.5) / pairs;
      const x = wide ? x0 + c * span + off : (x0 + x1) / 2 + off;
      const y = wide ? (y0 + y1) / 2 : y0 + c * span;
      ctx.moveTo(x - reach * 0.6, y - reach);
      ctx.lineTo(x + reach * 0.6, y + reach);
    }
    ctx.stroke();
  }
  ctx.restore();

  path();
  ctx.strokeStyle = ICE.edge;
  ctx.lineWidth = 0.05;
  ctx.stroke();
}
