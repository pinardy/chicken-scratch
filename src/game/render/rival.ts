import type { Game, Pose } from '../engine';
import { upOn } from '../planets';
import { FEATHERS, type Rooster } from '../rival';
import { turnOf } from '../turns';
import { COLORS, P, SH, TAU, type Overlay } from './theme';

/*
 * The rival rooster. No breed of hen looks like him: he stands on his feet instead of rolling, his comb has points and stands up over his
 * head, a tail of sickle feathers sticks out behind, and he scowls. Comb and tail stick out no further than a hat does (see hen.ts).
 * Until things start to move, an arrow on the ground says which way he will go and a dashed ring what he is after.
 */
type Ctx = CanvasRenderingContext2D;

const R = {
  body: '#2f6a5f',
  belly: '#3f8577',
  edge: '#173a34',
  tail: '#1d4841',
  tailShine: '#6fb5a3',
  cape: '#f0a63a',
  capeEdge: '#a8641a',
  comb: '#d63a2b',
  combEdge: '#7d1f16',
  leg: '#f0a63a',
};
/** Radians of his step per metre walked. */
const STRIDE = 8;

/** On the backdrop, which is painted once: what never moves. */
export function paintRivalsStatic(_ctx: Ctx, _game: Game): void {}

/** With the pieces: the roosters themselves. */
export function paintRivalsBack(ctx: Ctx, game: Game, overlay: Overlay, pose: Pose): void {
  if (!game.rivals) return;
  const still = overlay.clock === 0;
  for (const pass of ['shadow', 'body'] as const) {
    for (const he of game.rivals.roosters) {
      if (he.taken || !he.body.isActive()) continue;
      const p = game.pose(game.pieces.find((q) => q.body === he.body)!, pose);
      ctx.save();
      ctx.translate(p.x, p.y);
      if (pass === 'shadow') {
        ctx.beginPath();
        ctx.arc(SH[0], SH[1], he.r, 0, TAU);
        ctx.fillStyle = COLORS.shadow;
        ctx.fill();
      } else {
        stand(ctx, he);
        ctx.scale(he.r, he.r);
        paintRooster(ctx, still ? 0 : he.walked * STRIDE, Math.min(1, he.walked * 4), he.home, 0.045 / he.r);
      }
      ctx.restore();
    }
  }
}

/** In front of the pieces and of what has been drawn: where he is going, and what is left where a fox took him. */
export function paintRivals(ctx: Ctx, game: Game, overlay: Overlay, pose: Pose): void {
  if (!game.rivals) return;
  const still = overlay.clock === 0;
  for (const he of game.rivals.roosters) {
    if (he.taken) {
      if (he.taken.since < FEATHERS) paintFeathers(ctx, he.taken.x, he.taken.y, he.r, he.taken.since / FEATHERS, still);
      continue;
    }
    if (game.status !== 'ready' || !he.goal || !he.body.isActive()) continue;
    const p = game.pose(game.pieces.find((q) => q.body === he.body)!, pose);
    ctx.save();
    ctx.translate(p.x, p.y);
    stand(ctx, he);
    if (!he.there) paintWay(ctx, he.r);
    ctx.restore();
    paintAim(ctx, game, he);
  }
}

/** Feet towards the ground, wherever that is, and looking the way he goes. He always faces right in what is painted after this. */
function stand(ctx: Ctx, he: Rooster): void {
  const up = upOn(he.body);
  if (up) ctx.rotate(Math.atan2(-up[0], up[1]));
  ctx.scale(he.dir, turnOf(he.body) < 0 ? -1 : 1);
}

/**
 * The bird himself, in units of his radius, y up, facing right. `step` is how far he is into his stride (radians), `zest` how much he lifts
 * his feet (0..1), and `crows` has his beak open. `hair` is the width of the outline.
 */
export function paintRooster(ctx: Ctx, step: number, zest: number, crows: boolean, hair: number): void {
  ctx.lineCap = ctx.lineJoin = 'round';
  // Tail: three sickle feathers that arch up and back, out over the edge.
  for (const [i, lift] of [[0, 0], [1, 0.2], [2, 0.42]] as const) {
    ctx.beginPath();
    ctx.moveTo(-0.5, 0.25 - 0.1 * i);
    ctx.quadraticCurveTo(-0.85 - 0.12 * i, 1.28 - lift, -1.28 + 0.03 * i, 0.72 - 1.3 * lift);
    ctx.strokeStyle = R.edge;
    ctx.lineWidth = 0.3;
    ctx.stroke();
    ctx.strokeStyle = i === 1 ? R.tailShine : R.tail;
    ctx.lineWidth = 0.19;
    ctx.stroke();
  }
  // Comb: four points, the tallest in the middle. Nothing on a hen is pointed.
  ctx.beginPath();
  ctx.moveTo(-0.22, 0.8);
  for (const [x, y] of [[-0.2, 1.16], [-0.02, 0.98], [0.12, 1.3], [0.3, 1.0], [0.46, 1.22], [0.58, 0.9], [0.76, 1.02], [0.74, 0.6]]) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = R.comb;
  ctx.fill();
  ctx.strokeStyle = R.combEdge;
  ctx.lineWidth = 0.07;
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, TAU);
  ctx.fillStyle = R.body;
  ctx.fill();
  ctx.clip();
  // Belly.
  ctx.beginPath();
  ctx.ellipse(-0.05, -0.5, 0.66, 0.4, 0, 0, TAU);
  ctx.fillStyle = R.belly;
  ctx.fill();
  // The cape of his neck, with a scalloped hem.
  ctx.beginPath();
  ctx.moveTo(0.78, 0.75);
  ctx.quadraticCurveTo(0.2, 1.25, -0.5, 0.95);
  ctx.quadraticCurveTo(-0.62, 0.45, -0.42, -0.08);
  ctx.quadraticCurveTo(-0.24, 0.1, -0.16, -0.14);
  ctx.quadraticCurveTo(0.0, 0.08, 0.12, -0.16);
  ctx.quadraticCurveTo(0.26, 0.06, 0.4, -0.12);
  ctx.quadraticCurveTo(0.5, 0.1, 0.62, -0.02);
  ctx.quadraticCurveTo(1.1, 0.3, 0.78, 0.75);
  ctx.closePath();
  ctx.fillStyle = R.cape;
  ctx.fill();
  ctx.strokeStyle = R.capeEdge;
  ctx.lineWidth = 0.06;
  ctx.stroke();
  // Legs: one going back along the ground while the other swings forward, each with a spur.
  for (const [side, phase] of [[-1, 0], [1, Math.PI]] as const) {
    const x = side * 0.24 + 0.16 * Math.sin(step + phase) * zest;
    const lift = 0.14 * Math.max(0, Math.cos(step + phase)) * zest;
    ctx.beginPath();
    ctx.moveTo(x - 0.05, -0.46);
    ctx.lineTo(x, -0.8 + lift);
    ctx.moveTo(x - 0.16, -0.86 + lift);
    ctx.lineTo(x + 0.24, -0.83 + lift);
    ctx.moveTo(x - 0.02, -0.66 + lift);
    ctx.lineTo(x - 0.16, -0.6 + lift);
    ctx.strokeStyle = P.eye;
    ctx.lineWidth = 0.2;
    ctx.stroke();
    ctx.strokeStyle = R.leg;
    ctx.lineWidth = 0.11;
    ctx.stroke();
  }
  // Beak, open when he crows.
  ctx.beginPath();
  if (crows) {
    ctx.moveTo(0.5, 0.42);
    ctx.lineTo(0.98, 0.5);
    ctx.lineTo(0.62, 0.22);
    ctx.lineTo(0.96, 0.04);
    ctx.lineTo(0.5, 0.04);
  } else {
    ctx.moveTo(0.5, 0.36);
    ctx.lineTo(0.99, 0.16);
    ctx.lineTo(0.5, 0.0);
  }
  ctx.closePath();
  ctx.fillStyle = P.straw;
  ctx.fill();
  ctx.strokeStyle = P.strawDeep;
  ctx.lineWidth = 0.05;
  ctx.stroke();
  // Wattles, long ones.
  for (const x of [0.44, 0.6]) {
    ctx.beginPath();
    ctx.ellipse(x, -0.22, 0.1, 0.24, 0.12, 0, TAU);
    ctx.fillStyle = R.comb;
    ctx.fill();
    ctx.strokeStyle = R.combEdge;
    ctx.lineWidth = 0.04;
    ctx.stroke();
  }
  // Eye, under a brow that means it.
  ctx.beginPath();
  ctx.arc(0.26, 0.42, 0.17, 0, TAU);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0.3, 0.4, 0.1, 0, TAU);
  ctx.fillStyle = P.eye;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0.02, 0.72);
  ctx.lineTo(0.5, 0.5);
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = 0.12;
  ctx.stroke();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, TAU);
  ctx.strokeStyle = R.edge;
  ctx.lineWidth = hair;
  ctx.stroke();
}

/** An arrow along the ground in front of him, as for a hen who walks in her sleep (walker.ts), but with two heads: he is in a hurry. */
function paintWay(ctx: Ctx, r: number): void {
  const y = -r + 0.2;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(r + 0.16, y);
  ctx.lineTo(r + 0.74, y);
  for (const x of [r + 0.5, r + 0.76]) {
    ctx.moveTo(x - 0.2, y + 0.17);
    ctx.lineTo(x, y);
    ctx.lineTo(x - 0.2, y - 0.17);
  }
  for (const [color, width] of [[P.eye, 0.17], [R.comb, 0.09]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

/** A dashed ring round what he is after, with a small comb on top so that it is his and nobody else's. */
function paintAim(ctx: Ctx, game: Game, he: Rooster): void {
  const goal = he.goal!;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let f = goal.getFixtureList(); f; f = f.getNext()) {
    const box = f.getAABB(0);
    [x0, y0, x1, y1] = [Math.min(x0, box.lowerBound.x), Math.min(y0, box.lowerBound.y), Math.max(x1, box.upperBound.x), Math.max(y1, box.upperBound.y)];
  }
  if (x0 > x1) return;
  const [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2];
  const r = Math.min(1.6, Math.hypot(x1 - x0, y1 - y0) / 2) + 0.12;
  ctx.save();
  ctx.lineCap = 'round';
  for (const [color, width] of [[P.eye, 0.13], [R.comb, 0.065]] as const) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.setLineDash([0.16, 0.2]);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // The comb, on the side of the ring that he comes from if there is room above, or else below.
  const top = y + r + 0.3 < game.height ? 1 : -1;
  ctx.translate(x, y + top * (r + 0.02));
  ctx.scale(0.3, 0.3 * top);
  ctx.beginPath();
  ctx.moveTo(-0.5, 0);
  for (const [cx, cy] of [[-0.46, 0.42], [-0.24, 0.2], [0, 0.62], [0.24, 0.2], [0.46, 0.42], [0.5, 0]]) ctx.lineTo(cx, cy);
  ctx.closePath();
  ctx.fillStyle = R.comb;
  ctx.fill();
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = 0.12;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

/** Where a fox took him: a few feathers, that fly apart and sink. `t` is 0..1. */
function paintFeathers(ctx: Ctx, x: number, y: number, r: number, t: number, still: boolean): void {
  ctx.save();
  ctx.globalAlpha = 1 - t * t;
  for (let i = 0; i < 6; i++) {
    const a = 0.5 + i * 1.05;
    const far = r * (still ? 0.7 : 0.3 + 1.5 * t) * (0.7 + 0.1 * (i % 3));
    ctx.save();
    ctx.translate(x + far * Math.cos(a), y + far * Math.sin(a) * 0.8 - (still ? 0 : 0.5 * r * t * t));
    ctx.rotate(a + (still ? 0 : 2.5 * t * (i % 2 ? 1 : -1)));
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.3 * r, 0.1 * r, 0, 0, TAU);
    ctx.fillStyle = i % 3 === 0 ? R.cape : i % 3 === 1 ? R.body : R.tailShine;
    ctx.fill();
    ctx.strokeStyle = R.edge;
    ctx.lineWidth = 0.03;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
