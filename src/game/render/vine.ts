import { STEM } from '../climb';
import type { Game } from '../engine';
import { dist, lerp } from '../geometry';
import type { Vec } from '../types';
import { BLOOMS, WITHERS, type Vine, type Vines } from '../vines';
import { paintDropSign } from './can';
import { F, paintTongues, type Tongue } from './flame';
import { COLORS, P, SH, TAU } from './theme';

/**
 * Vines and their pots. The stem is as thick as what things collide with. The leaves and the flower are paper, and nothing minds
 * them. Before it grows, dots show the way it would take as things are, and the tag on the pot says how long it can get.
 */
const V = {
  stem: '#5d9a3a',
  light: '#a5d06a',
  edge: '#24451c',
  leaf: '#7bbb48',
  leafLight: '#c0e08a',
  dry: '#9a8250',
  petal: '#f4719f',
  petalEdge: '#7d1f45',
  pot: '#cf6f42',
  potLight: '#e59468',
  potEdge: '#6b2c17',
  soilDry: '#c9a679',
  soil: '#4a2c1a',
  way: '#2f6b22',
};
type Ctx = CanvasRenderingContext2D;

/** From one leaf to the next (m), and how much the stem grows on while one unfolds. */
const LEAVES = 0.34;
const UNFOLDS = 0.7;

const sizeOf = ({ def: { shape } }: Vine) => (shape.kind === 'box' ? shape : { w: 0.9, h: 0.7 });
/** A little too far and back again. */
const spring = (t: number) => 1 - (1 - t) ** 2 * Math.cos(t * 5);

/** The stretches that hang together, each with how far up the vine it starts. */
function runs(v: Vine): Array<{ points: Vec[]; from: number; root: boolean }> {
  const all: Array<{ points: Vec[]; from: number; root: boolean }> = [];
  let long = 0;
  for (const p of v.parts) {
    const last = all.at(-1);
    if (last && dist(last.points.at(-1)!, p.a) < 1e-6) last.points.push(p.b);
    else all.push({ points: [p.a, p.b], from: long, root: dist(p.a, v.foot) < 1e-6 });
    long += dist(p.a, p.b);
  }
  if (v.next) {
    const last = all.at(-1) ?? { points: [v.foot], from: 0, root: true };
    if (!all.length) all.push(last);
    last.points.push(lerp(v.tip.at, v.next.at, Math.min(1, v.done)));
  }
  return all;
}

function line(ctx: Ctx, points: Vec[]): void {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
}

/** Behind the pieces and the lines, as they grow behind whatever they hold on to. `clock` is for the flames. */
export function paintVines(ctx: Ctx, game: Game, clock: number): void {
  const { vines } = game;
  if (!vines) return;
  for (const v of vines.vines) {
    const all = runs(v);
    for (const pass of ['shadow', 'body'] as const) {
      ctx.save();
      if (pass === 'shadow') ctx.translate(...SH);
      for (const run of all) paintStem(ctx, run.points, run.from, v, pass === 'shadow');
      paintPot(ctx, v, pass === 'shadow');
      ctx.restore();
    }
    if (vines.pictured) {
      leaf(ctx, v.foot, 0.6, 0.45, false);
      leaf(ctx, v.foot, Math.PI - 0.6, 0.45, false);
    }
    paintTip(ctx, v, vines, all.at(-1)?.points ?? []);
    const tongues: Tongue[] = [];
    v.parts.forEach((p, i) => {
      if (p.litAt === null) return;
      line(ctx, [p.a, p.b]);
      ctx.strokeStyle = F.char;
      ctx.lineWidth = 2 * STEM;
      ctx.stroke();
      const t = Math.min(1, 0.4 + (vines.time - p.litAt) * 2);
      const at = lerp(p.a, p.b, 0.5);
      tongues.push({ x: at[0], y: at[1], w: 0.3 * t, h: 0.5 * t, seed: i, blown: [0, 0] });
    });
    if (tongues.length) paintTongues(ctx, tongues, clock);
  }
  for (const { points, step } of vines.withered) {
    const t = (vines.steps - step) / WITHERS;
    if (t >= 1) continue;
    // What has no root any more goes limp and pale.
    ctx.globalAlpha = 1 - t;
    line(ctx, points.map(([x, y]) => [x, y - 0.25 * t * t]));
    ctx.strokeStyle = V.edge;
    ctx.lineWidth = 2 * STEM * (1 - 0.4 * t);
    ctx.stroke();
    ctx.strokeStyle = V.dry;
    ctx.lineWidth = 2 * STEM * (1 - 0.4 * t) - 0.06;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function paintStem(ctx: Ctx, points: Vec[], from: number, v: Vine, shadow: boolean): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const total = v.long + (v.next ? dist(v.tip.at, v.next.at) * Math.min(1, v.done) : 0);
  // A leaf on this side, a leaf on that.
  let along = from;
  let n = Math.floor(from / LEAVES);
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const far = dist(a, b);
    if (far < 1e-6) continue;
    for (; (n + 1) * LEAVES <= along + far; n++) {
      const s = (n + 1) * LEAVES;
      const grown = Math.min(1, (total - s) / UNFOLDS);
      if (grown <= 0.05) continue;
      const at = lerp(a, b, (s - along) / far);
      const side = n % 2 ? 1 : -1;
      leaf(ctx, at, Math.atan2(b[1] - a[1], b[0] - a[0]) + side * (0.35 + 0.65 * grown), (0.27 + 0.05 * ((n * 7) % 3)) * spring(grown), shadow);
    }
    along += far;
  }
  line(ctx, points);
  if (shadow) {
    ctx.strokeStyle = COLORS.shadow;
    ctx.lineWidth = 2 * STEM;
    ctx.stroke();
    return;
  }
  ctx.strokeStyle = V.edge;
  ctx.lineWidth = 2 * STEM;
  ctx.stroke();
  ctx.strokeStyle = V.stem;
  ctx.lineWidth = 2 * STEM - 0.06;
  ctx.stroke();
  ctx.strokeStyle = V.light;
  ctx.lineWidth = 0.035;
  ctx.setLineDash([0.16, 0.12]);
  ctx.stroke();
  ctx.setLineDash([]);
}

function leaf(ctx: Ctx, [x, y]: Vec, angle: number, size: number, shadow: boolean): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(0.3 * size, 0.55 * size, 0.8 * size, 0.4 * size, 1.15 * size, 0);
  ctx.bezierCurveTo(0.8 * size, -0.4 * size, 0.3 * size, -0.55 * size, 0, 0);
  ctx.fillStyle = shadow ? COLORS.shadow : V.leaf;
  ctx.fill();
  if (!shadow) {
    ctx.strokeStyle = V.edge;
    ctx.lineWidth = 0.03;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0.2 * size, 0);
    ctx.lineTo(0.9 * size, 0);
    ctx.strokeStyle = V.leafLight;
    ctx.lineWidth = 0.025;
    ctx.stroke();
  }
  ctx.restore();
}

/** A curl that feels its way, or the flower. */
function paintTip(ctx: Ctx, v: Vine, vines: Vines, points: Vec[]): void {
  if (v.stunted || points.length < 2) return;
  const at = points[points.length - 1];
  if (v.grownAt !== null) return flower(ctx, at, 0.27 * spring(Math.min(1, (vines.steps - v.grownAt) / BLOOMS)));
  const [a, b] = [points[points.length - 2], at];
  const before = points.length > 2 ? points[points.length - 3] : a;
  const angle = dist(a, b) > 0.03 ? Math.atan2(b[1] - a[1], b[0] - a[0]) : Math.atan2(a[1] - before[1], a[0] - before[0]);
  const side = Math.floor(v.long / 0.9) % 2 ? 1 : -1;
  ctx.beginPath();
  ctx.moveTo(...at);
  for (let t = 0; t <= 1.001; t += 0.05) {
    // A spiral that starts out straight ahead.
    const r = 0.13 * (1 - 0.72 * t);
    const turn = t * 7.4;
    const [x, y] = [0.13 + r * Math.sin(turn) - 0.05 * (1 - t), side * (0.13 - r * Math.cos(turn))];
    ctx.lineTo(at[0] + x * Math.cos(angle) - y * Math.sin(angle), at[1] + x * Math.sin(angle) + y * Math.cos(angle));
  }
  ctx.strokeStyle = V.edge;
  ctx.lineWidth = 0.09;
  ctx.stroke();
  ctx.strokeStyle = V.light;
  ctx.lineWidth = 0.045;
  ctx.stroke();
}

function flower(ctx: Ctx, [x, y]: Vec, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + TAU / 4;
    ctx.moveTo(x + 0.62 * r * Math.cos(a) + 0.5 * r, y + 0.62 * r * Math.sin(a));
    ctx.arc(x + 0.62 * r * Math.cos(a), y + 0.62 * r * Math.sin(a), 0.5 * r, 0, TAU);
  }
  ctx.strokeStyle = V.petalEdge;
  ctx.lineWidth = 0.06;
  ctx.stroke();
  ctx.fillStyle = V.petal;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, 0.36 * r, 0, TAU);
  ctx.fillStyle = P.straw;
  ctx.fill();
  ctx.strokeStyle = P.strawDeep;
  ctx.lineWidth = 0.025;
  ctx.stroke();
}

/** Terracotta, on exactly its box. What is in it is pale and cracked until it has had some water. */
function paintPot(ctx: Ctx, v: Vine, shadow: boolean): void {
  const { w, h } = sizeOf(v);
  const { x, y } = v.body.getPosition();
  const wet = v.since !== null;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(v.body.getAngle());
  if (shadow) {
    ctx.fillStyle = COLORS.shadow;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
    return;
  }
  ctx.fillStyle = V.pot;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  const rim = Math.min(0.24, 0.3 * h);
  const soil = Math.min(0.12, 0.16 * h);
  ctx.fillStyle = V.potLight;
  ctx.fillRect(-w / 2, h / 2 - rim, w, rim);
  ctx.fillStyle = wet ? V.soil : V.soilDry;
  ctx.fillRect(-w / 2 + 0.06, h / 2 - soil, w - 0.12, soil);
  ctx.beginPath();
  if (!wet) {
    for (let i = 1; i * 0.16 < w - 0.12; i++) {
      const cx = -w / 2 + 0.06 + i * 0.16;
      ctx.moveTo(cx - 0.03, h / 2);
      ctx.lineTo(cx + 0.02, h / 2 - soil * 0.5);
      ctx.lineTo(cx - 0.01, h / 2 - soil);
    }
  }
  ctx.moveTo(-w / 2, h / 2 - rim);
  ctx.lineTo(w / 2, h / 2 - rim);
  ctx.strokeStyle = V.potEdge;
  ctx.lineWidth = 0.03;
  ctx.stroke();
  ctx.lineWidth = 0.05;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  // The tag: does it want water, and how long can it get?
  ctx.translate(0, -rim / 2);
  ctx.rotate(-v.body.getAngle());
  const tall = Math.min(0.4, 0.8 * (h - rim), 0.55 * w);
  ctx.beginPath();
  ctx.rect(-tall, -tall / 2, 2 * tall, tall);
  ctx.fillStyle = P.cream;
  ctx.fill();
  ctx.lineWidth = 0.025;
  ctx.stroke();
  paintDropSign(ctx, -0.6 * tall, -0.05 * tall, 0.27 * tall, wet);
  ctx.scale(1, -1);
  ctx.font = `700 ${0.74 * tall}px "Fredoka Variable", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = P.eye;
  ctx.fillText(`${Number(v.def.vine!.toFixed(1))} m`, 0.32 * tall, 0.05 * tall, 1.2 * tall);
  ctx.restore();
}

/** The way each would go as things are, and with the line that is being drawn as well. A bud at the end: it gets to its full length. */
export function paintVineWays(ctx: Ctx, game: Game): void {
  const { vines } = game;
  if (!vines || vines.pictured || (game.status !== 'ready' && game.status !== 'running')) return;
  for (const v of vines.vines) {
    const way = vines.route(v, game.stroke && game.inkPick !== 'ice' ? [game.stroke] : []);
    if (way.length < 2) continue;
    line(ctx, way);
    ctx.lineCap = 'round';
    ctx.setLineDash([0, 0.2]);
    ctx.strokeStyle = 'rgba(255, 250, 240, 0.9)';
    ctx.lineWidth = 0.13;
    ctx.stroke();
    ctx.strokeStyle = V.way;
    ctx.lineWidth = 0.075;
    ctx.stroke();
    ctx.setLineDash([]);
    const end = way[way.length - 1];
    let far = 0;
    for (let i = 1; i < way.length; i++) far += dist(way[i - 1], way[i]);
    if (v.long + far > v.def.vine! - 0.01) {
      ctx.globalAlpha = 0.75;
      flower(ctx, end, 0.2);
      ctx.globalAlpha = 1;
    } else {
      ctx.beginPath();
      ctx.arc(end[0], end[1], 0.1, 0, TAU);
      ctx.fillStyle = P.cream;
      ctx.fill();
      ctx.strokeStyle = V.way;
      ctx.lineWidth = 0.05;
      ctx.stroke();
    }
  }
}

/** By moonlight only their outline is to be seen. */
export function outlineVines(ctx: Ctx, game: Game, color: string): void {
  for (const v of game.vines?.vines ?? []) {
    for (const { points } of runs(v)) {
      line(ctx, points);
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.07;
      ctx.stroke();
    }
  }
}
