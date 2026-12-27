import type { Pose } from '../engine';
import { type Jelly, jellyOutline } from '../jelly';
import { lessMotion } from '../motion';
import type { PieceDef, Vec } from '../types';
import { COLORS, P, SH, TAU } from './theme';

/**
 * A set jelly, turned out of its mould: raspberry red, see-through, with a shine along its top and a face that goes along with whatever is done
 * to it. The firm ones are dark, with fruit in them, and the soft ones pale, with bubbles. Its outline is pushed in where something
 * presses on it.
 */
const FIRM = [178, 42, 72];
const SOFT = [246, 142, 158];
const EDGE = '#6d1730';
/** What drips off one that melts. */
export const JELLY_DROP = '#d4506c';
const SHINE = 'rgba(255, 246, 240, 0.75)';

type Ctx = CanvasRenderingContext2D;

/** Its outline, smoothed, as the current path. In the piece's own frame. */
export function jellyPath(ctx: Ctx, def: PieceDef, jelly?: Jelly): Vec[] {
  const pts = jellyOutline(def, jelly, !lessMotion());
  const n = pts.length;
  const half = (i: number): Vec => [(pts[i % n][0] + pts[(i + 1) % n][0]) / 2, (pts[i % n][1] + pts[(i + 1) % n][1]) / 2];
  ctx.beginPath();
  ctx.moveTo(...half(0));
  for (let i = 1; i <= n; i++) ctx.quadraticCurveTo(...pts[i % n], ...half(i));
  ctx.closePath();
  return pts;
}

/** Without a `jelly` it is one that nothing touches, as in the editor's pictures. */
export function paintJelly(ctx: Ctx, def: PieceDef, pose: Pose, pass: 'shadow' | 'body', jelly?: Jelly): void {
  if (def.shape.kind !== 'box') return;
  ctx.save();
  if (pass === 'shadow') ctx.translate(SH[0], SH[1]);
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.a);
  const pts = jellyPath(ctx, def, jelly);
  if (pass === 'shadow') {
    ctx.fillStyle = COLORS.shadow;
    ctx.fill();
    ctx.restore();
    return;
  }
  const soft = ((def.jelly ?? 5) - 1) / 9;
  const mix = (lift: number, alpha: number) => `rgba(${FIRM.map((c, i) => Math.round(Math.min(255, c + (SOFT[i] - c) * soft + lift))).join()}, ${alpha})`;
  ctx.fillStyle = mix(0, 0.9);
  ctx.fill();
  ctx.save();
  ctx.clip();

  // What is in it goes where the whole of it goes: by how it is drawn out, and where its middle has got to.
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of pts) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  const { w, h } = def.shape;
  const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  const at = (x: number, y: number): Vec => [cx + (x * (x1 - x0)) / w, cy + (y * (y1 - y0)) / h];
  const s = Math.min(w, h);

  // The deeper part below, with a wavy top to it.
  ctx.beginPath();
  const waves = Math.max(2, Math.round((w / s) * 2));
  ctx.moveTo(...at(-w / 2, -h));
  ctx.lineTo(...at(-w / 2, -0.24 * h));
  for (let i = 0; i < waves; i++) {
    const [a, b] = [(i / waves - 0.5) * w, ((i + 1) / waves - 0.5) * w];
    ctx.quadraticCurveTo(...at((a + b) / 2, (-0.24 + (i % 2 ? -0.1 : 0.1)) * h), ...at(b, -0.24 * h));
  }
  ctx.lineTo(...at(w / 2, -h));
  ctx.closePath();
  ctx.fillStyle = mix(-34, 0.55);
  ctx.fill();

  // Berries in the firm ones, bubbles in the soft ones, and some of each in between.
  const bits = Math.max(3, Math.min(9, Math.round((w * h) / (s * s) * 4)));
  for (let i = 0; i < bits; i++) {
    const [x, y] = at((((i * 0.618 + 0.17) % 1) - 0.5) * 0.8 * w, (((i * 0.382 + 0.3) % 1) - 0.5) * 0.76 * h);
    if (Math.hypot(x - cx, y - cy) < 0.27 * s) continue;
    ctx.beginPath();
    ctx.arc(x, y, (0.045 + 0.02 * (i % 3)) * Math.min(s, 1.4), 0, TAU);
    if ((i + 0.5) / bits > soft) {
      ctx.fillStyle = 'rgba(96, 14, 40, 0.75)';
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(255, 246, 240, 0.7)';
      ctx.lineWidth = 0.025;
      ctx.stroke();
    }
  }

  // Its shine, a little way in from its top left, as far as there is a top.
  ctx.lineCap = 'round';
  ctx.strokeStyle = SHINE;
  ctx.lineWidth = 0.075 * Math.min(s, 1.4);
  ctx.beginPath();
  ctx.moveTo(...at(-w / 2 + 0.13 * s, h / 2 - 0.42 * s));
  ctx.quadraticCurveTo(...at(-w / 2 + 0.14 * s, h / 2 - 0.15 * s), ...at(-w / 2 + 0.4 * s, h / 2 - 0.14 * s));
  ctx.moveTo(...at(-w / 2 + 0.56 * s, h / 2 - 0.14 * s));
  ctx.lineTo(...at(-w / 2 + 0.6 * s, h / 2 - 0.14 * s));
  ctx.stroke();

  face(ctx, cx, cy, Math.min(s, 1.6), (y1 - y0) / h, (x1 - x0) / w);
  ctx.restore();

  jellyPath(ctx, def, jelly);
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 0.05;
  ctx.stroke();
  ctx.restore();
}

/** Two eyes and a mouth, which opens when it is squashed. */
function face(ctx: Ctx, cx: number, cy: number, s: number, tall: number, wide: number): void {
  const squashed = Math.max(0, Math.min(1, (0.94 - Math.min(tall, wide)) / 0.25));
  const [x, y, r] = [0.17 * s * wide, 0.05 * s * tall, 0.055 * s];
  ctx.fillStyle = P.eye;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(cx + side * x, cy + y, r, r * (1 - 0.35 * squashed), 0, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(cx + side * x + 0.35 * r, cy + y + 0.35 * r, 0.36 * r, 0, TAU);
    ctx.fill();
  }
  ctx.beginPath();
  if (squashed > 0.35) {
    ctx.ellipse(cx, cy - 0.09 * s * tall, 0.05 * s, 0.05 * s * squashed, 0, 0, TAU);
    ctx.fillStyle = P.eye;
    ctx.fill();
  } else {
    ctx.arc(cx, cy - 0.03 * s, 0.085 * s, 1.15 * Math.PI, 1.85 * Math.PI);
    ctx.strokeStyle = P.eye;
    ctx.lineWidth = 0.03 * s;
    ctx.stroke();
  }
}
