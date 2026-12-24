import type { Game, Pose } from '../engine';
import { clipToRect, type Splash } from '../pond';
import { BOARD_H, BOARD_W, type Rect, type Vec } from '../types';

/**
 * Ponds, in two sheets like the rest of the paper farm: the deep water and its bed go behind everything
 * on the static layer, and a thin sheet goes over the front on the live one, so things in the water look
 * wet but stay easy to see.
 */
const W = {
  deepTop: '#5fb0cf',
  deepLow: '#2d6c97',
  front: 'rgba(38, 122, 170, 0.3)',
  air: 'rgba(222, 244, 250, 0.62)',
  crest: '#e9fbff',
  crestEdge: '#1f6d96',
  glint: 'rgba(233, 251, 255, 0.38)',
  mud: '#5b4a38',
  pebble: '#7d6a52',
  weed: 'rgba(38, 112, 84, 0.75)',
  weedLight: 'rgba(84, 160, 104, 0.7)',
};

/** Metres between points along the surface. */
const RES = 0.2;
/** How long a splash takes to fall back (s), and how long its waves last. */
const DROPS = 0.7;
const WAVES = 1.6;

/** Deep water, mud and weeds. Goal markings are painted on top of this, so the water never hides them. */
export function paintPondBack(ctx: CanvasRenderingContext2D, water: Rect[]): void {
  for (const { x, y, w, h } of water) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    const deep = ctx.createLinearGradient(0, y + h, 0, y);
    deep.addColorStop(0, W.deepTop);
    deep.addColorStop(1, W.deepLow);
    ctx.fillStyle = deep;
    ctx.fillRect(x, y, w, h);

    const tall = Math.min(1.5, h * 0.35);
    ctx.lineCap = 'round';
    for (let i = 0; i * 1.7 + 0.5 < w; i++) {
      const wx = x + 0.5 + i * 1.7 + 0.35 * Math.sin(i * 2.4);
      for (const [dx, k, color] of [[-0.12, 0.7, W.weed], [0.05, 1, W.weedLight], [0.2, 0.55, W.weed]] as const) {
        const top = tall * k * (0.7 + 0.3 * Math.sin(i * 1.9 + 1));
        ctx.beginPath();
        ctx.moveTo(wx + dx, y);
        ctx.bezierCurveTo(wx + dx - 0.16, y + top * 0.35, wx + dx + 0.18, y + top * 0.65, wx + dx, y + top);
        ctx.strokeStyle = color;
        ctx.lineWidth = 0.08;
        ctx.stroke();
      }
    }
    // The bed is low enough to lie within the floor's own line, so nothing seems to sink into it.
    ctx.fillStyle = W.mud;
    ctx.fillRect(x, y, w, 0.06);
    ctx.fillStyle = W.pebble;
    ctx.beginPath();
    for (let i = 0; i * 0.55 < w; i++) {
      const px = x + i * 0.55 + 0.2 * Math.sin(i * 3.1);
      ctx.moveTo(px + 0.1, y);
      ctx.ellipse(px, y, 0.1 + 0.04 * Math.sin(i * 1.7), 0.07, 0, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.restore();
  }
}

/**
 * The dry room inside boats, baskets and hollow shapes. It is painted because it is what holds them up:
 * the more of it a shape has for its ink, the higher it floats.
 */
export function paintPondAir(ctx: CanvasRenderingContext2D, game: Game, pose: Pose): void {
  const { pond } = game;
  if (!pond) return;
  ctx.beginPath();
  for (const hull of dryRooms(game, pose)) {
    for (const r of pond.water) trace(ctx, clipToRect(hull, r));
  }
  ctx.fillStyle = W.air;
  ctx.fill();
}

function dryRooms(game: Game, pose: Pose): Vec[][] {
  const out: Vec[][] = [];
  const cups = game.pieces.filter((p) => p.def.shape.kind === 'cup');
  for (const item of [...cups, ...game.drawn.filter((d) => !d.gone)]) {
    const hull = game.pond?.vesselHull(item.body);
    if (!hull) continue;
    const { x, y, a } = game.pose(item, pose);
    const c = Math.cos(a);
    const s = Math.sin(a);
    out.push(hull.map(([px, py]) => [x + px * c - py * s, y + px * s + py * c]));
  }
  return out;
}

function trace(ctx: CanvasRenderingContext2D, pts: Vec[]): void {
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  if (pts.length) ctx.closePath();
}

/** The near sheet and the surface. `clock` moves the ripples, and stands still for reduced motion. */
export function paintPondFront(ctx: CanvasRenderingContext2D, game: Game, clock: number, pose: Pose): void {
  const { pond } = game;
  if (!pond) return;
  ctx.save();
  // Water stays out of the dry rooms, so whoever is in the boat doesn't look drowned.
  for (const hull of dryRooms(game, pose)) {
    ctx.beginPath();
    ctx.rect(-1, -1, BOARD_W + 2, BOARD_H + 2);
    trace(ctx, hull);
    ctx.clip('evenodd');
  }
  for (const r of pond.water) {
    const top = r.y + r.h;
    const n = Math.max(1, Math.round(r.w / RES));
    const crest: Vec[] = [];
    for (let i = 0; i <= n; i++) {
      const x = r.x + (i * r.w) / n;
      crest.push([x, top + ripple(x, clock) + waves(x, top, pond.splashes, pond.time)]);
    }
    const line = () => crest.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));

    ctx.beginPath();
    line();
    ctx.lineTo(r.x + r.w, r.y);
    ctx.lineTo(r.x, r.y);
    ctx.closePath();
    ctx.fillStyle = W.front;
    ctx.fill();

    // A few glints below the surface, drifting with it.
    ctx.beginPath();
    for (let i = 0; i * 1.3 + 0.6 < r.w; i++) {
      const row = 0.32 + 0.3 * (i % 3);
      if (row > r.h - 0.3) continue;
      const x = r.x + 0.35 + i * 1.3 + 0.18 * Math.sin(clock * 0.7 + i * 1.3);
      const half = 0.16 + 0.05 * (i % 2);
      if (x + half > r.x + r.w) continue;
      ctx.moveTo(x - half, top - row);
      ctx.quadraticCurveTo(x, top - row + 0.05, x + half, top - row);
    }
    ctx.strokeStyle = W.glint;
    ctx.lineWidth = 0.05;
    ctx.stroke();

    ctx.save();
    ctx.lineCap = 'butt';
    ctx.beginPath();
    line();
    ctx.strokeStyle = W.crestEdge;
    ctx.lineWidth = 0.13;
    ctx.stroke();
    ctx.strokeStyle = W.crest;
    ctx.lineWidth = 0.07;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  for (const s of pond.splashes) paintDrops(ctx, s, pond.time - s.time);
}

function ripple(x: number, clock: number): number {
  return 0.03 * Math.sin(x * 2.1 + clock * 1.4) + 0.018 * Math.sin(x * 4.3 - clock * 2.1);
}

/** Waves running out from recent splashes. Only paint: the water that things float in stays level. */
function waves(x: number, top: number, splashes: Splash[], time: number): number {
  let y = 0;
  for (const s of splashes) {
    const t = time - s.time;
    if (t > WAVES || Math.abs(s.at[1] - top) > 0.01) continue;
    const d = Math.max(0, Math.abs(x - s.at[0]) - s.half);
    const near = Math.exp(-((d - t * 2.2) ** 2) * 2.5);
    y += 0.16 * s.size * (1 - t / WAVES) * near * Math.cos(d * 5 - t * 11);
  }
  return y;
}

/** Drops thrown up where something went in. */
function paintDrops(ctx: CanvasRenderingContext2D, { at, half, size }: Splash, t: number): void {
  if (t > DROPS) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, (DROPS - t) * 4);
  ctx.beginPath();
  const n = 6 + 2 * Math.round(size * 2);
  for (let i = 0; i < n; i++) {
    const side = (i / (n - 1)) * 2 - 1;
    const up = (2.2 + 1.8 * size) * (1 - 0.35 * Math.abs(side)) * (i % 2 ? 0.8 : 1);
    const x = at[0] + Math.sign(side) * half + side * (0.25 + 1.6 * t) * (0.5 + size * 0.7);
    const y = at[1] + up * t - 5 * t * t;
    if (y < at[1]) continue;
    const r = 0.045 + 0.045 * size * (i % 3 === 0 ? 1 : 0.6);
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }
  ctx.strokeStyle = W.crestEdge;
  ctx.lineWidth = 0.05;
  ctx.stroke();
  ctx.fillStyle = W.crest;
  ctx.fill();
  ctx.restore();
}
