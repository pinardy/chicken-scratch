import type { PieceDef, Vec } from '../types';
import { TAU } from './theme';

/** Snowballs, and the snow on what they roll over. */
const S = {
  white: '#f7fbfd',
  shade: '#cfdfea',
  line: '#7f9fb8',
  edge: '#5f7f99',
  sparkle: '#b9d3e4',
};

/** How far apart the windings of a snowball are (m). They stay that thick, so a bigger ball shows more of them. */
const PITCH = 0.13;

/** Rolled up like a carpet. Called with the silhouette as the current path; returns the edge colour. */
export function paintSnowball(ctx: CanvasRenderingContext2D, r: number, angle: number): string {
  ctx.fillStyle = S.white;
  ctx.fill();
  ctx.clip();
  // The shade is underneath, however far it has rolled.
  ctx.save();
  ctx.rotate(-angle);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.arc(-0.16 * r, 0.22 * r, r * 0.98, 0, TAU, true);
  ctx.fillStyle = S.shade;
  ctx.fill('evenodd');
  ctx.restore();
  ctx.beginPath();
  const end = ((r - 0.02) / PITCH) * TAU;
  for (let a = 0.6; a < end; a += 0.3) {
    const d = (a / TAU) * PITCH;
    ctx.lineTo(d * Math.cos(a), d * Math.sin(a));
  }
  ctx.lineTo(r * Math.cos(end), r * Math.sin(end));
  ctx.strokeStyle = S.line;
  ctx.lineWidth = 0.035;
  ctx.stroke();
  return S.edge;
}

/** How deep the snow lies (m), on something that is thick enough. */
const DEEP = 0.17;
/** It stays on whatever side faces up at least this much. */
const STEEPEST = 0.3;

/** A white cap on every side that faces up, painted inside the piece. In the piece's own frame, which is at `angle`. */
export function paintSnowCap(ctx: CanvasRenderingContext2D, def: PieceDef, angle: number): void {
  const s = def.shape;
  if (s.kind !== 'box' && s.kind !== 'poly' && s.kind !== 'plank') return;
  const pts: Vec[] = s.kind === 'poly' ? s.points : [[-s.w / 2, -s.h / 2], [s.w / 2, -s.h / 2], [s.w / 2, s.h / 2], [-s.w / 2, s.h / 2]];
  const n = pts.length;
  const turned = pts.reduce((sum, [x, y], i) => sum + x * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * y, 0) < 0 ? -1 : 1;
  const thick = s.kind === 'poly' ? DEEP * 2.5 : Math.min(s.w, s.h);
  const deep = Math.min(DEEP, thick * 0.45);
  ctx.save();
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.clip();
  pts.forEach(([x0, y0], i) => {
    const [x1, y1] = pts[(i + 1) % n];
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 0.01) return;
    const [ux, uy] = [(x1 - x0) / len, (y1 - y0) / len];
    // Out of the piece.
    const [nx, ny] = [uy * turned, -ux * turned];
    if (nx * Math.sin(angle) + ny * Math.cos(angle) < STEEPEST) return;
    const at = (d: number, k: number): Vec => [x0 + ux * d - nx * deep * k, y0 + uy * d - ny * deep * k];
    const humps = Math.max(1, Math.round(len / 0.42));
    ctx.beginPath();
    ctx.moveTo(...at(0, -0.5));
    ctx.lineTo(...at(0, 0.62));
    for (let j = 0; j < humps; j++) {
      const sag = 1.05 + 0.4 * Math.sin(j * 2.3 + i);
      ctx.quadraticCurveTo(...at(((j + 0.5) * len) / humps, sag), ...at(((j + 1) * len) / humps, 0.62));
    }
    ctx.lineTo(...at(len, -0.5));
    ctx.closePath();
    ctx.fillStyle = S.white;
    ctx.fill();
    ctx.strokeStyle = S.line;
    ctx.lineWidth = 0.035;
    ctx.stroke();
    ctx.beginPath();
    for (let d = 0.3; d < len - 0.1; d += 0.62) {
      const [px, py] = at(d + 0.12 * Math.sin(d * 9), 0.38);
      ctx.moveTo(px + 0.022, py);
      ctx.arc(px, py, 0.022, 0, TAU);
    }
    ctx.fillStyle = S.sparkle;
    ctx.fill();
  });
  ctx.restore();
}
