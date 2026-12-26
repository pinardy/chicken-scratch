import type { Game, Pose } from '../engine';
import { BURST, isPopcorn, type Kernel } from '../popcorn';
import type { PieceDef, Vec } from '../types';
import type { Ctx } from './flame';
import { COLORS, P, SH, TAU, trace } from './theme';

/**
 * Kernels and popcorn. A kernel is a fat golden seed that gets darker as it gets hot, splits open and trembles, with a ring along its edge
 * that fills up until it pops. A little arrow says which way it is going to jump. Popcorn is a white cloud, and no two are quite alike.
 */
const C = {
  seed: [240, 176, 44],
  toast: [142, 74, 28],
  seedEdge: '#6d3c10',
  tip: '#fff0c4',
  track: '#fff6e3',
  fill: '#c8501a',
  puff: '#fffaf0',
  shade: '#eed9a8',
  butter: '#f7cf62',
  edge: '#7d5a2a',
  hull: '#9c5a22',
};

/** A number that is always the same for the same name. */
function seedOf(id: string): number {
  let n = 7;
  for (let i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) % 9973;
  return n;
}

/** How a closed outline goes, `far` radii out in every direction. */
function ringOf(far: (a: number) => number, n = 48): Vec[] {
  return Array.from({ length: n }, (_, i): Vec => {
    const a = (i / n) * TAU;
    return [Math.cos(a) * far(a), Math.sin(a) * far(a)];
  });
}

/** Round all the way, but for the shoulders on either side of its tip, which is at the bottom. */
const SEED = ringOf((a) => {
  const off = Math.abs(((a + TAU / 4 + TAU / 2) % TAU) - TAU / 2);
  return off > 1.05 ? 1 : 1 - 0.13 * Math.sin((off / 1.05) * Math.PI);
}, 64);

interface Cloud {
  /** The puffs it is made of, and all of them as one outline. In radii. */
  puffs: Array<{ x: number; y: number; r: number }>;
  outline: Vec[];
}

const LOOKS = 7;
const clouds: Cloud[] = Array.from({ length: LOOKS }, (_, look) => {
  let n = look * 7919 + 13;
  const dice = () => (n = (n * 16807) % 2147483647) / 2147483647;
  dice();
  const count = 5 + (look % 2);
  const start = dice() * TAU;
  const puffs = Array.from({ length: count }, (_, i) => {
    const a = start + ((i + (dice() - 0.5) * 0.36) / count) * TAU;
    const r = 0.4 + dice() * 0.12;
    return { x: Math.cos(a) * (1 - r), y: Math.sin(a) * (1 - r), r };
  });
  const outline = ringOf((a) => {
    let far = 0.6;
    for (const p of puffs) {
      const along = p.x * Math.cos(a) + p.y * Math.sin(a);
      const off = p.x ** 2 + p.y ** 2 - along ** 2;
      if (off < p.r ** 2) far = Math.max(far, along + Math.sqrt(p.r ** 2 - off));
    }
    return far;
  }, 72);
  return { puffs, outline };
});

/** The outline of either, as a path. It never goes outside the circle that the engine knows. */
export function cornPath(ctx: Ctx, def: PieceDef): void {
  const r = def.shape.kind === 'ball' ? def.shape.r : 0.25;
  ctx.beginPath();
  trace(ctx, (isPopcorn(def) ? clouds[seedOf(def.id) % LOOKS].outline : SEED).map(([x, y]): Vec => [x * r, y * r]));
}

export function paintPopcorn(ctx: Ctx, game: Game, still: boolean, pose: Pose): void {
  const { popcorn } = game;
  if (!popcorn) return;
  const all = popcorn.kernels.flatMap((k) => {
    const left = game.pigs?.leftOf(k.body) ?? 1;
    if (!left || game.fires?.isBurnt(k.body)) return [];
    const { x, y, a } = game.pose(k.piece, pose);
    // It shakes harder and harder. Nobody has to see that who would rather not.
    const shake = k.hot && !still ? 0.012 + 0.03 * (k.heated / k.needs) ** 2 : 0;
    const t = popcorn.time * 60 + seedOf(k.def.id);
    return [{ k, left, x: x + shake * Math.sin(t * 1.9), y: y + shake * Math.cos(t * 2.3), a: a + shake * 3 * Math.sin(t * 1.3) }];
  });
  for (const { k, x, y, a, left } of all) {
    ctx.save();
    ctx.translate(x + SH[0], y + SH[1]);
    ctx.rotate(a);
    ctx.scale(left, left);
    cornPath(ctx, k.piece.def);
    ctx.fillStyle = COLORS.shadow;
    ctx.fill();
    ctx.restore();
  }
  for (const { k, x, y, a, left } of all) {
    const { def } = k.piece;
    const r = def.shape.kind === 'ball' ? def.shape.r : 0.25;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.scale(left, left);
    if (k.popped) paintCloud(ctx, def, r);
    else paintSeed(ctx, def, r, Math.min(1, k.heated / k.needs));
    ctx.restore();
    if (!k.popped && k.heated > 0) paintGauge(ctx, x, y, r, Math.min(1, k.heated / k.needs));
  }
  // Which way each of them goes, once it is known.
  for (const { k, x, y } of all) {
    const way = popcorn.aim(k);
    if (way) paintArrow(ctx, [x, y], way, k.piece.def.shape.kind === 'ball' ? k.piece.def.shape.r : 0.25);
  }
}

function paintSeed(ctx: Ctx, def: PieceDef, r: number, done: number): void {
  cornPath(ctx, def);
  ctx.save();
  ctx.fillStyle = `rgb(${C.seed.map((v, i) => Math.round(v + (C.toast[i] - v) * done)).join(',')})`;
  ctx.fill();
  ctx.clip();
  // The pale germ at its tip, as on every kernel of corn.
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.72, r * 0.42, r * 0.5, 0, 0, TAU);
  ctx.fillStyle = C.tip;
  ctx.fill();
  // A shine, so that it is known for something hard.
  ctx.beginPath();
  ctx.ellipse(-r * 0.36, r * 0.42, r * 0.24, r * 0.13, 0.6, 0, TAU);
  ctx.fillStyle = 'rgba(255, 250, 235, 0.75)';
  ctx.fill();
  if (done > 0.45) {
    // It splits, and white shows.
    const open = (done - 0.45) / 0.55;
    ctx.beginPath();
    for (const [sx, sy, turn] of [[0.12, 0.22, 0.5], [-0.3, 0, -0.7]]) {
      const [c, s] = [Math.cos(turn) * r, Math.sin(turn) * r];
      const long = 0.3 + 0.35 * open;
      const wide = 0.05 + 0.15 * open;
      trace(ctx, ([[-long, 0], [-long * 0.3, wide], [long * 0.2, wide * 0.7], [long, 0], [long * 0.3, -wide], [-long * 0.4, -wide * 0.6]] as Vec[]).map(([x, y]): Vec => [sx * r + x * c - y * s, sy * r + x * s + y * c]));
    }
    ctx.strokeStyle = C.seedEdge;
    ctx.lineWidth = r * 0.12;
    ctx.stroke();
    ctx.fillStyle = C.puff;
    ctx.fill();
  }
  ctx.restore();
  cornPath(ctx, def);
  ctx.strokeStyle = C.seedEdge;
  ctx.lineWidth = 0.045;
  ctx.stroke();
}

/** Along its edge, from the top round: how much of its time it has had. */
function paintGauge(ctx: Ctx, x: number, y: number, r: number, done: number): void {
  const arc = (to: number, color: string, width: number) => {
    ctx.beginPath();
    ctx.arc(x, y, r, TAU / 4, TAU / 4 - TAU * Math.min(0.9999, to), true);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  ctx.lineCap = 'butt';
  arc(1, P.eye, 0.115);
  arc(1, C.track, 0.07);
  arc(done, C.fill, 0.07);
  ctx.lineCap = 'round';
}

function paintArrow(ctx: Ctx, [x, y]: Vec, [ux, uy]: Vec, r: number): void {
  const at = (along: number, across: number): Vec => [x + ux * (r + along) - uy * across, y + uy * (r + along) + ux * across];
  ctx.beginPath();
  trace(ctx, [at(0.36, 0), at(0.2, 0.11), at(0.2, 0.035), at(0.05, 0.035), at(0.05, -0.035), at(0.2, -0.035), at(0.2, -0.11)]);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255, 250, 235, 0.9)';
  ctx.lineWidth = 0.08;
  ctx.stroke();
  ctx.fillStyle = C.fill;
  ctx.fill();
}

function paintCloud(ctx: Ctx, def: PieceDef, r: number): void {
  const { puffs } = clouds[seedOf(def.id) % LOOKS];
  cornPath(ctx, def);
  ctx.save();
  ctx.fillStyle = C.shade;
  ctx.fill();
  ctx.clip();
  ctx.scale(r, r);
  const dot = (x: number, y: number, size: number, color: string) => {
    ctx.beginPath();
    ctx.arc(x, y, size, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
  };
  // Each puff is lit from the upper left, and what is left of the shade is the folds in between.
  puffs.forEach(({ x, y, r: size }, i) => {
    dot(x, y, size, C.shade);
    dot(x - 0.05, y + 0.06, size * 0.88, i % 3 === 1 ? '#fff3cf' : C.puff);
  });
  dot(0.02, 0, 0.36, C.shade);
  dot(-0.03, 0.05, 0.31, C.puff);
  // What is left of the kernel, and a dab of butter.
  ctx.beginPath();
  ctx.ellipse(0.1, -0.12, 0.17, 0.1, 0.5, 0, TAU);
  ctx.fillStyle = C.hull;
  ctx.fill();
  const b = puffs[2];
  dot(b.x * 0.9, b.y * 0.9, 0.12, C.butter);
  ctx.restore();
  cornPath(ctx, def);
  ctx.strokeStyle = C.edge;
  ctx.lineWidth = 0.05;
  ctx.stroke();
}

/** A small burst where one has popped: strokes that fly out, and crumbs of its shell. `still` has them stay where they are and fade. */
export function paintPops(ctx: Ctx, game: Game, still: boolean): void {
  const { popcorn } = game;
  if (!popcorn?.bursting) return;
  for (const k of popcorn.kernels) paintPop(ctx, k, popcorn.time, still);
}

function paintPop(ctx: Ctx, { burst, def }: Kernel, time: number, still: boolean): void {
  if (!burst || time - burst.time >= BURST) return;
  const age = (time - burst.time) / BURST;
  const t = still ? 0.4 : 1 - (1 - age) ** 3;
  const seed = seedOf(def.id);
  const { at: [x, y], r } = burst;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(seed);
  ctx.globalAlpha = Math.min(1, 1.8 * (1 - age));
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    const [from, to] = [r * (1.5 + 1.6 * t), r * (1.5 + (i % 2 ? 2 : 2.8) * t)];
    ctx.moveTo(Math.cos(a) * from, Math.sin(a) * from);
    ctx.lineTo(Math.cos(a) * to, Math.sin(a) * to);
  }
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = 0.1;
  ctx.stroke();
  ctx.strokeStyle = C.puff;
  ctx.lineWidth = 0.06;
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const a = 0.4 + (i / 4) * TAU;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * r * (1.2 + 2.6 * t), Math.sin(a) * r * (1.2 + 2.6 * t), 0.06, 0.035, a * 3 + 6 * t, 0, TAU);
    ctx.fillStyle = C.hull;
    ctx.fill();
  }
  ctx.restore();
}
