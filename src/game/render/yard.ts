import type { Game, Pose } from '../engine';
import type { PieceDef, Vec } from '../types';
import { foxParts, type Fox, type Trampoline, type Wind } from '../yard';
import { dressFox, flinching } from './fox';
import { COLORS, P, SH, trace } from './theme';

/** Fans, trampolines and the fox. Like every other piece, each is painted inside its collision shape. */
const Y = {
  fan: '#b5392c',
  fanDark: '#7d2218',
  fanMouth: '#3b2620',
  blade: '#f0e2c4',
  steel: '#8d99a3',
  steelLight: '#d5dde2',
  mat: '#2b5f8f',
  matLight: '#5b9bd0',
  wind: '#ffffff',
  windEdge: 'rgba(64, 120, 158, 0.55)',
  fox: '#e2752a',
  foxDark: '#b9531a',
  foxEdge: '#7a3413',
  foxSock: '#4a2a1c',
};

/** Metres between streaks across the stream, and how fast they travel. */
const LANE = 0.3;
const STREAK_SPEED = 3.2;
const STREAK_GAP = 1.9;
/** How long a trampoline goes on wobbling (s). */
const WOBBLE = 0.6;

/** `clock` drives the blades and streaks. It stands still for people who prefer reduced motion. */
export function paintYard(ctx: CanvasRenderingContext2D, game: Game, clock: number, pose: Pose): void {
  const yard = game.yard;
  if (!yard) return;
  for (const w of yard.winds) if (!w.off && !w.swiped) paintWind(ctx, w, clock);
  for (const pass of ['shadow', 'body'] as const) {
    for (const piece of game.pieces) {
      const fan = yard.winds.find((w) => w.body === piece.body);
      const tramp = yard.trampolines.find((t) => t.body === piece.body);
      const fox = yard.foxes.find((f) => f.body === piece.body);
      if ((!fan && !tramp && !fox) || fox?.scare?.fled) continue;
      const p = game.pose(piece, pose);
      ctx.save();
      if (pass === 'shadow') ctx.translate(SH[0], SH[1]);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      if (pass === 'shadow') {
        silhouette(ctx, piece.def, fox?.dir ?? 1);
        ctx.fillStyle = COLORS.shadow;
        ctx.fill();
      } else if (fan) paintFan(ctx, piece.def, fan.off ? 0 : clock);
      else if (tramp) paintTrampoline(ctx, tramp, yard.time);
      else if (fox) paintFox(ctx, fox);
      ctx.restore();
    }
  }
}

function silhouette(ctx: CanvasRenderingContext2D, def: PieceDef, dir: 1 | -1): void {
  ctx.beginPath();
  if (def.shape.kind === 'box') ctx.rect(-def.shape.w / 2, -def.shape.h / 2, def.shape.w, def.shape.h);
  if (def.shape.kind === 'fox') for (const part of foxParts(def.shape.w, dir)) trace(ctx, part);
}

/**
 * The stream: a pale band that ends where the wind does, with streaks running along it. Both stop at
 * whatever is in the way, so the sheltered patch behind a shape can be seen as well as felt.
 */
function paintWind(ctx: CanvasRenderingContext2D, w: Wind, clock: number): void {
  const n = w.from.length;
  const gap = w.width / n;
  ctx.save();
  // Work in a frame with the fan's face at x = 0, blowing along +x.
  const mid: Vec = [(w.from[0][0] + w.from[n - 1][0]) / 2, (w.from[0][1] + w.from[n - 1][1]) / 2];
  ctx.translate(mid[0], mid[1]);
  ctx.rotate(Math.atan2(w.dir[1], w.dir[0]));
  const band = ctx.createLinearGradient(0, 0, w.reach, 0);
  band.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
  band.addColorStop(0.7, 'rgba(255, 255, 255, 0.24)');
  band.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = band;
  ctx.beginPath();
  w.free.forEach((d, i) => ctx.rect(0, -w.width / 2 + i * gap, d, gap));
  ctx.fill();

  const lanes = Math.max(2, Math.round(w.width / LANE));
  for (let k = 0; k < lanes; k++) {
    const y = -w.width / 2 + ((k + 0.5) * w.width) / lanes;
    const stop = w.free[Math.min(n - 1, Math.floor((y + w.width / 2) / gap))];
    // Neighbouring lanes are out of step, so the streaks never line up into a wall.
    const shift = (clock * STREAK_SPEED + k * 0.83 * STREAK_GAP) % STREAK_GAP;
    for (let x = shift - STREAK_GAP; x < stop; x += STREAK_GAP) {
      const from = Math.max(0.05, x);
      const to = Math.min(stop - 0.05, x + 0.75 + 0.25 * (k % 3));
      if (to - from < 0.12) continue;
      ctx.globalAlpha = Math.max(0.12, 1 - (from / w.reach) ** 2);
      ctx.beginPath();
      for (let i = 0; i <= 6; i++) {
        const sx = from + ((to - from) * i) / 6;
        const sy = y + 0.035 * Math.sin(sx * 3.4 + k);
        if (i) ctx.lineTo(sx, sy);
        else ctx.moveTo(sx, sy);
      }
      ctx.strokeStyle = Y.windEdge;
      ctx.lineWidth = 0.085;
      ctx.stroke();
      ctx.strokeStyle = Y.wind;
      ctx.lineWidth = 0.045;
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** A barn fan in a red housing, seen at an angle so its blades show, blowing out of the right-hand face. */
function paintFan(ctx: CanvasRenderingContext2D, def: PieceDef, clock: number): void {
  if (def.shape.kind !== 'box') return;
  const { w, h } = def.shape;
  silhouette(ctx, def, 1);
  ctx.fillStyle = Y.fan;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // The back of the housing falls into shade; the open side is a pale grille.
  ctx.fillStyle = Y.fanDark;
  ctx.fillRect(-w / 2, -h / 2, w * 0.14, h);
  ctx.fillStyle = Y.steelLight;
  ctx.fillRect(w / 2 - w * 0.13, -h / 2, w * 0.13, h);
  ctx.beginPath();
  for (let y = -h / 2 + 0.1; y < h / 2; y += 0.14) {
    ctx.moveTo(w / 2 - w * 0.13, y);
    ctx.lineTo(w / 2, y);
  }
  ctx.strokeStyle = Y.steel;
  ctx.lineWidth = 0.03;
  ctx.stroke();
  // Mouth and blades: a circle squashed sideways.
  const r = h * 0.43;
  ctx.translate(0.02 * w, 0);
  ctx.scale((w * 0.31) / r, 1);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = Y.fanMouth;
  ctx.fill();
  ctx.strokeStyle = P.straw;
  ctx.lineWidth = 0.07;
  ctx.stroke();
  ctx.rotate(-clock * 7);
  ctx.fillStyle = Y.blade;
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(0.42 * r, 0.3 * r, 0.3 * r, 0.86 * r);
    ctx.quadraticCurveTo(0, 0.96 * r, -0.1 * r, 0.8 * r);
    ctx.closePath();
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 0.17 * r, 0, Math.PI * 2);
  ctx.fillStyle = P.straw;
  ctx.fill();
  ctx.restore();
  edge(ctx, def, P.timberEdge);
}

/** A mat on a row of coil springs. The mat dips and wobbles after each bounce. */
function paintTrampoline(ctx: CanvasRenderingContext2D, t: Trampoline, time: number): void {
  const { def } = t;
  if (def.shape.kind !== 'box') return;
  const { w, h } = def.shape;
  const since = time - t.sprungAt;
  const dip = since < WOBBLE ? 0.32 * h * (1 - since / WOBBLE) * Math.cos(since * 26) : 0;
  const top = h / 2;
  const base = -h / 2 + 0.16 * h;
  const mat = 0.24 * h;
  silhouette(ctx, def, 1);
  ctx.fillStyle = P.cream;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // The mat sags most in the middle and not at all where it is tied to the frame.
  const sag = (x: number) => Math.max(0, dip) * (1 - ((2 * x) / w) ** 2);
  const coils = Math.max(3, Math.round(w / 0.5));
  for (const [color, width] of [[P.timberEdge, 0.07], [Y.steelLight, 0.036]] as const) {
    ctx.beginPath();
    for (let i = 0; i < coils; i++) {
      const x = -w / 2 + 0.12 + ((i + 0.5) * (w - 0.24)) / coils;
      const hi = top - mat - sag(x);
      for (let k = 0; k <= 4; k++) {
        const px = x + (k % 2 ? 0.12 : -0.12);
        const py = base + ((hi - base) * k) / 4;
        if (k) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
      }
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  // Wooden frame: base and two end posts.
  ctx.fillStyle = P.wood;
  ctx.fillRect(-w / 2, -h / 2, w, base + h / 2);
  ctx.fillRect(-w / 2, -h / 2, 0.12, h);
  ctx.fillRect(w / 2 - 0.12, -h / 2, 0.12, h);
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 0.12, base);
  ctx.lineTo(w / 2 - 0.12, base);
  ctx.strokeStyle = P.woodEdge;
  ctx.lineWidth = 0.03;
  ctx.stroke();
  // Mat, with a light stripe along the top.
  for (const [color, from, depth] of [[Y.mat, 0, mat], [Y.matLight, 0, mat * 0.35]] as const) {
    ctx.beginPath();
    for (let i = 0; i <= 12; i++) {
      const x = -w / 2 + (w * i) / 12;
      ctx.lineTo(x, top - from - sag(x));
    }
    for (let i = 12; i >= 0; i--) {
      const x = -w / 2 + (w * i) / 12;
      ctx.lineTo(x, top - depth - sag(x));
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.restore();
  edge(ctx, def, P.timberEdge);
}

function edge(ctx: CanvasRenderingContext2D, def: PieceDef, color: string): void {
  silhouette(ctx, def, 1);
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.045;
  ctx.stroke();
}

/** The fox: orange coat, dark socks, white muzzle and brush tip, and a look that means it. */
export function paintFox(ctx: CanvasRenderingContext2D, fox: Fox): void {
  const { def } = fox;
  if (def.shape.kind !== 'fox') return;
  const u = def.shape.w;
  // A bob in his step, too small to show up as a gap between the paint and the collision shape.
  ctx.translate(0, 0.025 * Math.abs(Math.sin(fox.walked * 9)));
  // Mirror the drawing instead of repeating it: from here on he always faces right, one unit long.
  ctx.scale(fox.dir * u, u);
  // Ducking under a blow, with his feet where they are.
  const duck = 1 - 0.28 * flinching(fox);
  ctx.transform(1, 0, 0, duck, 0, -0.33 * (1 - duck));
  ctx.beginPath();
  for (const part of foxParts(1, 1)) trace(ctx, part);
  // Edge first: filling over it leaves only the outer half, so the joins between parts don't show.
  ctx.strokeStyle = Y.foxEdge;
  ctx.lineWidth = 0.05 / u;
  ctx.stroke();
  ctx.fillStyle = Y.fox;
  ctx.fill();
  ctx.save();
  ctx.clip();
  const blob = (color: string, pts: Vec[]) => {
    ctx.beginPath();
    trace(ctx, pts);
    ctx.fillStyle = color;
    ctx.fill();
  };
  // White tip on the brush, with a ragged join.
  blob(P.cream, [[-0.6, 0.12], [-0.45, 0.17], [-0.41, 0.12], [-0.37, 0.19], [-0.32, 0.17], [-0.3, 0.4], [-0.6, 0.4]]);
  // Socks.
  blob(Y.foxSock, [[-0.4, -0.4], [-0.1, -0.4], [-0.1, -0.24], [-0.4, -0.24]]);
  blob(Y.foxSock, [[0, -0.4], [0.25, -0.4], [0.25, -0.24], [0, -0.24]]);
  // Pale chest under the chin.
  blob(P.cream, [[0.2, -0.06], [0.06, -0.02], [0.1, -0.15], [0.22, -0.18]]);
  // Haunch and the line where the brush meets the body.
  ctx.beginPath();
  ctx.arc(-0.2, -0.08, 0.1, -0.6, 1.9);
  ctx.moveTo(-0.27, -0.09);
  ctx.quadraticCurveTo(-0.25, 0, -0.27, 0.07);
  ctx.strokeStyle = Y.foxDark;
  ctx.lineWidth = 0.018;
  ctx.stroke();
  // Head: a shade line under the jaw lifts it off the body.
  ctx.beginPath();
  ctx.moveTo(0.09, 0.13);
  ctx.quadraticCurveTo(0.07, 0, 0.17, -0.055);
  ctx.stroke();
  // White muzzle and cheek.
  blob(P.cream, [[0.52, 0.045], [0.4, 0.05], [0.3, 0.03], [0.18, 0.02], [0.14, -0.04], [0.2, -0.1], [0.52, -0.1]]);
  // Dark insides of the ears.
  blob(Y.foxSock, [[0.128, 0.17], [0.18, 0.195], [0.138, 0.28]]);
  blob(Y.foxSock, [[0.275, 0.195], [0.335, 0.185], [0.33, 0.285]]);
  // Nose.
  ctx.beginPath();
  ctx.arc(0.485, 0.02, 0.034, 0, Math.PI * 2);
  ctx.fillStyle = P.eye;
  ctx.fill();
  // A sly mouth.
  ctx.beginPath();
  ctx.moveTo(0.46, -0.015);
  ctx.quadraticCurveTo(0.38, -0.045, 0.3, -0.005);
  ctx.strokeStyle = Y.foxEdge;
  ctx.lineWidth = 0.014;
  ctx.stroke();
  // Narrowed eye under a slanting brow.
  ctx.beginPath();
  if (fox.asleep) {
    ctx.arc(0.295, 0.115, 0.04, Math.PI * 1.1, Math.PI * 1.9);
    ctx.strokeStyle = P.eye;
    ctx.lineWidth = 0.02;
    ctx.stroke();
  } else {
    ctx.ellipse(0.295, 0.095, 0.036, 0.03, 0, 0, Math.PI * 2);
    ctx.fillStyle = P.eye;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0.307, 0.103, 0.01, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(0.235, 0.15);
  ctx.lineTo(0.345, 0.112);
  ctx.strokeStyle = Y.foxEdge;
  ctx.lineWidth = 0.022;
  ctx.stroke();
  ctx.restore();
  if (def.nerve || def.cunning) dressFox(ctx, fox);
}
