import { STIR, hiveParts, type Hive } from '../bees';
import type { Game } from '../engine';
import { dist, lerp } from '../geometry';
import type { PieceDef, Vec } from '../types';
import { COLORS, P, SH, TAU, strokeMark, trace } from './theme';

/** Straw hives, and what comes out of them. */
const H = {
  straw: '#e6b04a',
  light: '#f3cb74',
  coil: '#a8701c',
  edge: '#6b430f',
  mouth: '#3a2212',
  bee: '#ffcf3a',
  stripe: '#2b1a12',
  wing: 'rgba(255, 255, 255, 0.9)',
  haze: 'rgba(255, 244, 205, 0.5)',
};

type Ctx = CanvasRenderingContext2D;

/** Bees in a swarm. */
const MANY = 13;
/** Half the length of one (m), a bit more than life size so that they can be told from flies on a phone. */
const BEE = 0.135;
/** How far the swarm spreads (m). */
const WIDE = 0.52;
const HIGH = 0.46;
/** Round whom they are after. */
const RING = 0.12;

/** The outline of a hive in its own frame. */
export function hivePath(ctx: Ctx, def: PieceDef): void {
  const { skep, stand } = hiveParts(def);
  ctx.beginPath();
  trace(ctx, stand);
  trace(ctx, skep);
}

/** One bee, facing right, `s` metres from the middle to either end. */
function paintBee(ctx: Ctx, s: number, flying: boolean): void {
  ctx.fillStyle = H.wing;
  ctx.strokeStyle = H.stripe;
  ctx.lineWidth = 0.2 * s;
  // Wings up in the air, or folded back.
  for (const [x, y, turn] of flying ? [[-0.35, 0.75, 1.9], [0.15, 0.8, 1.35]] : [[-0.45, 0.45, 2.7]]) {
    ctx.beginPath();
    ctx.ellipse(x * s, y * s, 0.62 * s, 0.34 * s, turn, 0, TAU);
    ctx.stroke();
    ctx.fill();
  }
  ctx.beginPath();
  ctx.ellipse(0, 0, s, 0.62 * s, 0, 0, TAU);
  ctx.lineWidth = 0.34 * s;
  ctx.stroke();
  ctx.fillStyle = H.bee;
  ctx.fill();
  ctx.beginPath();
  for (const [x, y] of [[-0.42, 0.5], [0.1, 0.56]]) {
    ctx.moveTo(x * s, y * s);
    ctx.lineTo(x * s, -y * s);
  }
  ctx.lineWidth = 0.27 * s;
  ctx.lineCap = 'butt';
  ctx.stroke();
  ctx.lineCap = 'round';
  // The head.
  ctx.beginPath();
  ctx.arc(0.74 * s, 0.02 * s, 0.34 * s, 0, TAU);
  ctx.fillStyle = H.stripe;
  ctx.fill();
}

export function paintHives(ctx: Ctx, game: Game, still: boolean): void {
  for (const hive of game.bees?.hives ?? []) {
    const { x, y } = hive.body.getPosition();
    // They can be heard, and seen, to get up.
    const shake = hive.mood === 'stirred' && !still ? 0.09 * Math.sin((hive.since / STIR) * TAU * 3) : 0;
    for (const shadow of [true, false]) {
      ctx.save();
      if (shadow) ctx.translate(SH[0], SH[1]);
      ctx.translate(x, y);
      ctx.rotate(hive.body.getAngle() + shake);
      if (shadow) {
        hivePath(ctx, hive.def);
        ctx.fillStyle = COLORS.shadow;
        ctx.fill();
      } else paintHive(ctx, hive);
      ctx.restore();
    }
  }
}

function paintHive(ctx: Ctx, { def, mood, since }: Hive): void {
  if (def.shape.kind !== 'box') return;
  const { w, h } = def.shape;
  const { skep, stand } = hiveParts(def);
  const outline = (pts: Vec[], fill: string, edge: string) => {
    ctx.beginPath();
    trace(ctx, pts);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = edge;
    ctx.lineWidth = 0.045;
    ctx.stroke();
  };
  outline(stand, P.timber, P.timberEdge);
  outline(skep, H.straw, H.edge);
  ctx.save();
  ctx.beginPath();
  trace(ctx, skep);
  ctx.clip();
  // Rolls of straw, one on top of the other, sagging a little.
  const rolls = Math.max(4, Math.round((0.9 * h) / 0.15));
  const roll = (0.9 * h) / rolls;
  for (let i = 0; i < rolls; i++) {
    const y = -0.4 * h + (i + 1) * roll;
    ctx.beginPath();
    ctx.moveTo(-w / 2, y + 0.02 * h);
    ctx.quadraticCurveTo(0, y - 0.05 * h, w / 2, y + 0.02 * h);
    ctx.strokeStyle = H.coil;
    ctx.lineWidth = 0.035;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-w / 2, y - 0.6 * roll + 0.02 * h);
    ctx.quadraticCurveTo(-0.2 * w, y - 0.6 * roll - 0.03 * h, 0, y - 0.6 * roll - 0.02 * h);
    ctx.strokeStyle = H.light;
    ctx.lineWidth = 0.03;
    ctx.stroke();
  }
  ctx.restore();
  // The way in.
  const r = 0.15 * Math.min(w, 1.2 * h);
  const foot = -0.39 * h;
  ctx.beginPath();
  ctx.moveTo(-r, foot);
  ctx.lineTo(-r, foot + 0.6 * r);
  ctx.arc(0, foot + 0.6 * r, r, Math.PI, 0, true);
  ctx.lineTo(r, foot);
  ctx.closePath();
  ctx.fillStyle = H.mouth;
  ctx.fill();
  ctx.strokeStyle = H.edge;
  ctx.lineWidth = 0.05;
  ctx.stroke();
  const s = Math.min(0.12, 0.13 * Math.min(w, h));
  if (mood === 'home') {
    for (const [x, y, turn] of [[-0.2 * w, 0.13 * h, 0.5], [0.24 * w, -0.1 * h, 2.4]]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(turn);
      paintBee(ctx, s, false);
      ctx.restore();
    }
  } else if (mood === 'out') {
    // Out: for how long still.
    const left = Math.max(0, 1 - since / def.bees!);
    const [at, size] = [0.1 * h, 0.21 * Math.min(w, h)];
    ctx.beginPath();
    ctx.arc(0, at, size, 0, TAU);
    ctx.fillStyle = COLORS.ink;
    ctx.fill();
    ctx.strokeStyle = COLORS.inkEdge;
    ctx.lineWidth = 0.04;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, at);
    ctx.arc(0, at, size - 0.035, Math.PI / 2, Math.PI / 2 + TAU * left);
    ctx.closePath();
    ctx.fillStyle = COLORS.goal;
    ctx.fill();
  }
}

/** Before anything moves: whom they would go for, and which way she would be pushed. With honey on the board, where that keeps them. */
export function paintSwarmPlans(ctx: Ctx, game: Game): void {
  if (game.status !== 'ready') return;
  for (const h of game.bees?.hives ?? []) {
    // Not on the sheet with the pictures of all pieces.
    if (!h.def.fixed) continue;
    const { prey, lure } = game.bees!.aim(h);
    if (lure) paintWay(ctx, h.at, lure, 0.3);
    if (!prey) continue;
    const { x, y } = prey.body.getPosition();
    const r = prey.r * (prey.fox ? 0.9 : 1) + RING;
    paintWay(ctx, h.at, [x, y], r);
    const way = x < h.at[0] ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(x + way * (r + 0.13), y + 0.16);
    ctx.lineTo(x + way * (r + 0.3), y);
    ctx.lineTo(x + way * (r + 0.13), y - 0.16);
    strokeMark(ctx, 0.06, 'ink');
  }
}

function paintWay(ctx: Ctx, from: Vec, to: Vec, r: number): void {
  const d = dist(from, to);
  ctx.setLineDash([0.02, 0.2]);
  if (d > r + 0.75) {
    ctx.beginPath();
    ctx.moveTo(...lerp(from, to, 0.62 / d));
    ctx.lineTo(...lerp(from, to, 1 - (r + 0.1) / d));
    strokeMark(ctx, 0.03, 'ink');
  }
  ctx.setLineDash([0.14, 0.12]);
  ctx.beginPath();
  ctx.arc(...to, r, 0, TAU);
  strokeMark(ctx, 0.05, 'ink');
  ctx.setLineDash([]);
}

/** Over everything else, the dark included: the swarms. */
export function paintSwarms(ctx: Ctx, game: Game, still: boolean): void {
  for (const h of game.bees?.hives ?? []) {
    if (h.mood !== 'out' && h.mood !== 'back') continue;
    const at = lerp(h.prev, h.at, game.alpha);
    // Until they are there, it shows whom they are after.
    if (h.prey && !h.there) {
      const { x, y } = h.prey.body.getPosition();
      paintWay(ctx, at, [x, y], h.prey.r * (h.prey.fox ? 0.9 : 1) + RING);
    }
    // They come out of the hive one after another, and go in the same way.
    const size = Math.min(1, h.mood === 'out' ? 0.35 + 2 * h.since : 0.35 + 0.8 * dist(at, h.home));
    const t = still ? 0 : game.bees!.clock - (1 - game.alpha) / 60;
    ctx.beginPath();
    ctx.ellipse(at[0], at[1], WIDE * size + 0.12, HIGH * size + 0.12, 0, 0, TAU);
    ctx.fillStyle = H.haze;
    ctx.fill();
    for (let i = 0; i < MANY; i++) {
      // Spread evenly, all going round one another, each with a dance of its own.
      const a = 2.4 * i + 1.6 * t;
      const out = Math.sqrt((i + 0.4) / MANY);
      const x = at[0] + size * (WIDE * out * Math.cos(a) + 0.1 * Math.sin(t * (9 + (i % 4)) + i));
      const y = at[1] + size * (HIGH * out * Math.sin(a) + 0.1 * Math.cos(t * (8 + (i % 5)) + 2 * i));
      ctx.save();
      ctx.translate(x, y);
      const left = h.prey ? h.prey.body.getPosition().x < x : (i % 2 === 0);
      ctx.scale(left ? -1 : 1, 1);
      ctx.rotate(0.35 * Math.sin(i + t * 5));
      paintBee(ctx, BEE, true);
      ctx.restore();
    }
  }
}
