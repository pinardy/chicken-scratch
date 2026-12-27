import type { Circuits } from '../circuits';
import type { Game, PieceInstance, Pose } from '../engine';
import { dist, nearestOnPath } from '../geometry';
import { DOT_R } from '../stroke';
import { BOARD_W, type PieceDef, type Vec } from '../types';
import { boltPath, paintBulb, paintSocket } from './bulb';
import { paintField } from './magnet';
import { layerOf, piecePath } from './pieces';
import { TAU } from './theme';

/**
 * Power, painted over the things that have it: bulbs that are on, copper with a current running through it, away from where it
 * comes in, a spark wherever it goes from one thing to the next, and where water is in the way. On a board without power there
 * is nothing here to paint but the signs on what needs it.
 */
const C = {
  glow: 'rgba(255, 205, 64, 0.5)',
  core: '#fff7bd',
  spark: '#fffbe0',
  sparkEdge: '#e0861a',
  halo: '255, 214, 92',
  wet: '#1f5f96',
  wetEdge: '#e9f6ff',
  wetBolt: '#ffd23e',
};

/** How far apart the pulses in a wire are (m), and how fast they go (m/s). */
const PULSE = 0.46;
const RUN = 2.4;

type Ctx = CanvasRenderingContext2D;

/** `clock` stands still for people who prefer less motion. Then the pulses do too, and still show what is live. */
export function paintCircuits(ctx: Ctx, game: Game, clock: number, pose: Pose): void {
  const { circuits } = game;
  if (!circuits) return;
  for (const piece of circuits.shining) paintShining(ctx, piece, game.pose(piece, pose));
  if (circuits.flowing) {
    paintLive(ctx, game, circuits, clock, pose);
    circuits.contacts.forEach((at, i) => paintSpark(ctx, at, clock, i));
  }
  for (const piece of game.pieces) if (piece.def.wired && piece.body.isActive()) paintSign(ctx, piece, game.pose(piece, pose), circuits.isLive(piece.body));
  for (const at of circuits.shorted) paintShort(ctx, at);
}

/** What magnets do while they have power. This goes on the live layer first of all, and leaves out what is nailed down: that is on the layer below. */
export function paintLiveFields(ctx: Ctx, game: Game, pose: Pose): void {
  if (!game.circuits || !game.magnets?.magnets.some((m) => m.def.wired && !m.off)) return;
  paintField(ctx, game.magnets.magnets, true);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000';
  for (const piece of game.pieces) {
    if (layerOf(piece.def) !== 'static') continue;
    const { x, y, a } = game.pose(piece, pose);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    piecePath(ctx, piece.def);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function paintShining(ctx: Ctx, { def }: PieceInstance, { x, y, a }: Pose): void {
  const halo = ctx.createRadialGradient(x, y, 0.2, x, y, 1.15);
  halo.addColorStop(0, `rgba(${C.halo}, 0.75)`);
  halo.addColorStop(1, `rgba(${C.halo}, 0)`);
  ctx.beginPath();
  ctx.arc(x, y, 1.15, 0, TAU);
  ctx.fillStyle = halo;
  ctx.fill();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  piecePath(ctx, def);
  ctx.save();
  const edge = paintBulb(ctx, def, true);
  ctx.restore();
  piecePath(ctx, def);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 0.045;
  ctx.stroke();
  ctx.restore();
}

function paintLive(ctx: Ctx, game: Game, circuits: Circuits, clock: number, pose: Pose): void {
  const place = (p: Pose) => {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
  };
  for (const { def, body, prev } of game.pieces) {
    if (!(def.metal || def.key) || !circuits.isLive(body)) continue;
    place(game.pose({ body, prev }, pose));
    piecePath(ctx, def);
    ctx.strokeStyle = C.glow;
    ctx.lineWidth = 0.12;
    ctx.stroke();
    ctx.restore();
  }
  for (const d of game.drawn) {
    const from = d.gone ? null : circuits.entryOf(d.body);
    if (!from || d.ink !== 'copper') continue;
    place(game.pose(d, pose));
    if (d.points.length === 1) {
      ctx.beginPath();
      ctx.arc(0, 0, DOT_R * 0.55, 0, TAU);
      ctx.fillStyle = C.core;
      ctx.fill();
    } else {
      for (const way of waysFrom(from, d.points)) {
        ctx.beginPath();
        way.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.strokeStyle = C.glow;
        ctx.lineWidth = 0.13;
        ctx.stroke();
        ctx.setLineDash([PULSE * 0.4, PULSE * 0.6]);
        ctx.lineDashOffset = -clock * RUN;
        ctx.strokeStyle = C.core;
        ctx.lineWidth = 0.075;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineDashOffset = 0;
      }
    }
    ctx.restore();
  }
}

/** The line from here to one end, and to the other. */
function waysFrom(from: Vec, points: Vec[]): Vec[][] {
  const at = nearestOnPath(from, points);
  let i = 1;
  while (i < points.length - 1 && dist(points[i - 1], at) + dist(at, points[i]) > dist(points[i - 1], points[i]) + 1e-6) i++;
  return [[at, ...points.slice(0, i).reverse()], [at, ...points.slice(i)]];
}

/** A little star that turns this way and that. */
function paintSpark(ctx: Ctx, [x, y]: Vec, clock: number, i: number): void {
  const beat = clock === 0 ? 0 : Math.sin(clock * 23 + i * 2.1);
  const r = 0.17 + 0.05 * beat;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(0.3 + 0.25 * beat + i);
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * TAU;
    const at = k % 2 ? r * 0.42 : r;
    if (k) ctx.lineTo(at * Math.cos(a), at * Math.sin(a));
    else ctx.moveTo(at, 0);
  }
  ctx.closePath();
  ctx.strokeStyle = C.sparkEdge;
  ctx.lineWidth = 0.06;
  ctx.stroke();
  ctx.fillStyle = C.spark;
  ctx.fill();
  ctx.restore();
}

function paintSign(ctx: Ctx, { def }: PieceInstance, { x, y, a }: Pose, on: boolean): void {
  const [dx, dy, r] = signAt(def);
  const [c, s] = [Math.cos(a), Math.sin(a)];
  paintSocket(ctx, x + c * dx - s * dy, y + s * dx + c * dy, r, on);
}

/** Where on it the sign goes, and how big it is: clear of what else there is to see, and of the sign of its buttons. */
function signAt({ shape, gate, belt, hub }: PieceDef): [number, number, number] {
  if (shape.kind !== 'box') return [0, 0, 0.24];
  const { w, h } = shape;
  const r = Math.min(0.26, w / 2 - 0.02, h / 2 - 0.02);
  // Below it to one side, as what is on it hides the rest.
  if (hub) return [w * 0.45, -w * 0.45, 0.19];
  if (belt !== undefined) return [Math.min(0, r + 0.12 - w / 2), 0, r];
  if (gate) return h > w ? [0, r + 0.1 - h / 2, r] : [r + 0.1 - w / 2, 0, r];
  return [r - w / 2, r - h / 2, r];
}

/** Under water: lightning, crossed out. */
function paintShort(ctx: Ctx, [x, y]: Vec): void {
  const r = 0.27;
  ctx.save();
  ctx.translate(Math.min(BOARD_W - r - 0.05, Math.max(r + 0.05, x)), y + r * 0.5);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fillStyle = C.wet;
  ctx.fill();
  ctx.strokeStyle = C.wetEdge;
  ctx.lineWidth = 0.045;
  ctx.stroke();
  boltPath(ctx, r * 0.72);
  ctx.fillStyle = C.wetBolt;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-0.7 * r, 0.7 * r);
  ctx.lineTo(0.7 * r, -0.7 * r);
  ctx.stroke();
  ctx.restore();
}
