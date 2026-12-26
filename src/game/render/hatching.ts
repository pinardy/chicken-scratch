import { Vec2 } from 'planck';
import type { Body, CircleShape, PolygonShape } from 'planck';
import type { Game, Pose } from '../engine';
import { LINE_FLAME, flameOf } from '../fire';
import { centroid, dist, nearestOnPath } from '../geometry';
import { GLOW, SHELL_TIME, type Clutch } from '../hatching';
import { convexHull } from '../pond';
import { isCorn } from '../popcorn';
import type { Vec } from '../types';
import { BLUE, eggPath, halfShell } from './egg';
import type { Ctx } from './flame';
import { COLORS, P, SH, TAU } from './theme';

/**
 * Eggs that hatch: a blue one with a window in it that a chick looks out of, which gets wider as the time comes. And the ring around
 * everything alight in which an egg gets warm.
 */
const H = {
  hole: '#2b1a12',
  /** The ring, and what fills up as an egg gets warmer. */
  glow: 'rgba(255, 158, 54, 0.2)',
  ring: '#c8501a',
  halo: 'rgba(255, 250, 235, 0.85)',
  fill: '#f58a1f',
};

// --------------------------------------------------------------- the ring

/** A dash and a gap of the ring together (m). */
const DASH = 0.34;

/** Something that is alight, flames included: its corners, how far around those it is warm, and what it is. */
interface Heat {
  hull: Vec[];
  reach: number;
  /** Not yet: it could be set alight. */
  cold?: boolean;
  /** Has waves over it, so that it is known for warmth without its colour. */
  waves?: boolean;
}

/** How far it is warm around whatever burns. Before anything moves, also around what could burn. */
export function paintGlow(ctx: Ctx, game: Game, clock: number, pose: Pose): void {
  const { hatching, popcorn, fires } = game;
  // Kernels of popcorn get hot in the very same ring.
  if (!fires || !((hatching?.ring && hatching.eggs.some((e) => hatching.waits(e))) || (popcorn?.ring && popcorn.kernels.some((k) => !k.popped && k.body.isActive())))) return;
  const all: Heat[] = [];
  for (const k of fires.kindling) {
    const cold = k.litAt === null;
    if (!k.body.isActive() || k.burnt || k.doused || (cold && (game.status !== 'ready' || isCorn(k.def)))) continue;
    const p = game.pose(k, pose);
    const { corners, round } = cornersOf(k.body, p);
    const up = flameOf(k.def);
    all.push({ hull: convexHull(corners.flatMap(([x, y]): Vec[] => [[x, y], [x, y + up]])), reach: round + GLOW, cold, waves: !cold && k.forever });
  }
  for (const f of fires.fuses) {
    for (const b of f.bits) {
      if (b.litAt === null) continue;
      const box = b.fixtures[0].getAABB(0);
      const round = b.fixtures.reduce((r, x) => Math.max(r, x.getShape().getRadius()), 0);
      const c: Vec = b.points.length > 1 ? mid(b.body, b.points) : [(box.lowerBound.x + box.upperBound.x) / 2, (box.lowerBound.y + box.upperBound.y) / 2];
      all.push({ hull: [c, [c[0], c[1] + LINE_FLAME]], reach: Math.max(round, 0.09) + GLOW });
    }
  }
  // How far each of them goes from its middle.
  const spans = new Map(all.map((h) => [h, spanOf(h.hull)]));
  const hot = all.filter((h) => !h.cold);
  const busy = hatching?.eggs.some((e) => e.by === 'fire') || popcorn?.kernels.some((k) => k.hot);

  ctx.save();
  // All in one, as two fires side by side are no warmer than one.
  ctx.beginPath();
  for (const h of hot) around(h).forEach(({ at }, i) => (i ? ctx.lineTo(...at) : ctx.moveTo(...at)));
  ctx.fillStyle = H.glow;
  ctx.fill();
  if (busy) ctx.fill();

  const dashes = (list: Heat[], among: Heat[]) => {
    ctx.beginPath();
    for (const h of list) {
      around(h).forEach(({ at: [x, y], way: [ux, uy] }) => {
        if (among.some((o) => o !== h && covers(o, spans.get(o)!, x, y))) return;
        ctx.moveTo(x - ux * DASH * 0.27, y - uy * DASH * 0.27);
        ctx.lineTo(x + ux * DASH * 0.27, y + uy * DASH * 0.27);
      });
    }
  };
  ctx.lineCap = 'round';
  dashes(hot, hot);
  ctx.strokeStyle = H.halo;
  ctx.lineWidth = 0.13;
  ctx.stroke();
  ctx.strokeStyle = H.ring;
  ctx.lineWidth = 0.065;
  ctx.stroke();
  dashes(all.filter((h) => h.cold), all);
  ctx.globalAlpha = 0.4;
  ctx.strokeStyle = BLUE.edge;
  ctx.lineWidth = 0.04;
  ctx.stroke();
  ctx.globalAlpha = 1;
  for (const h of hot) if (h.waves) paintWaves(ctx, h, clock);
  ctx.restore();
}

/** Three little waves rising in the upper part of the ring. */
function paintWaves(ctx: Ctx, { hull, reach }: Heat, clock: number): void {
  const top = Math.max(...hull.map((p) => p[1]));
  const x = (Math.min(...hull.map((p) => p[0])) + Math.max(...hull.map((p) => p[0]))) / 2;
  const y = top + reach * 0.56;
  ctx.beginPath();
  for (const k of [-1, 0, 1]) {
    const lift = 0.04 * Math.sin(clock * 3 + k);
    const [a, b] = [x + k * 0.26, y - Math.abs(k) * 0.07 + lift];
    ctx.moveTo(a, b - 0.17);
    ctx.bezierCurveTo(a + 0.13, b - 0.07, a - 0.13, b + 0.07, a, b + 0.17);
  }
  ctx.strokeStyle = H.halo;
  ctx.lineWidth = 0.12;
  ctx.stroke();
  ctx.strokeStyle = H.ring;
  ctx.lineWidth = 0.06;
  ctx.stroke();
}

/** Where the corners of a body are this frame, and how far it is rounded beyond them. */
function cornersOf(body: Body, { x, y, a }: Pose): { corners: Vec[]; round: number } {
  const corners: Vec[] = [];
  let round = 0;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  for (let f = body.getFixtureList(); f; f = f.getNext()) {
    if (f.isSensor()) continue;
    const circle = f.getType() === 'circle';
    const own = circle ? [(f.getShape() as CircleShape).getCenter()] : (f.getShape() as PolygonShape).m_vertices;
    if (circle) round = Math.max(round, f.getShape().getRadius());
    for (const v of own) corners.push([x + v.x * c - v.y * s, y + v.x * s + v.y * c]);
  }
  return { corners, round };
}

function mid(body: Body, points: Vec[]): Vec {
  const [p, q] = [points[0], points[points.length - 1]];
  const w = body.getWorldPoint(new Vec2((p[0] + q[0]) / 2, (p[1] + q[1]) / 2));
  return [w.x, w.y];
}

/** The line that runs `reach` metres around a hull, a dash at a time, anticlockwise. */
function around({ hull, reach }: Heat): Array<{ at: Vec; way: Vec }> {
  const n = hull.length;
  const sides = hull.map((p, i) => {
    const q = hull[(i + 1) % n];
    return { p, long: dist(p, q), turn: Math.atan2(q[1] - p[1], q[0] - p[0]) };
  });
  const area = hull.reduce((sum, [x, y], i) => sum + x * hull[(i + 1) % n][1] - hull[(i + 1) % n][0] * y, 0);
  if (area < 0) return around({ hull: [...hull].reverse(), reach });
  const whole = sides.reduce((sum, s) => sum + s.long, 0) + TAU * reach;
  const count = Math.max(8, Math.round(whole / DASH));
  const gap = whole / count;
  const out: Array<{ at: Vec; way: Vec }> = [];
  let left = 0;
  sides.forEach(({ p, long, turn }, i) => {
    // Round the corner first, then along the side.
    const before = n === 1 ? -Math.PI : sides[(i + n - 1) % n].turn;
    const bend = n === 1 ? TAU : (((turn - before) % TAU) + TAU) % TAU;
    for (; left < bend * reach; left += gap) {
      const a = before - Math.PI / 2 + left / reach;
      out.push({ at: [p[0] + Math.cos(a) * reach, p[1] + Math.sin(a) * reach], way: [-Math.sin(a), Math.cos(a)] });
    }
    left -= bend * reach;
    const [ux, uy] = [Math.cos(turn), Math.sin(turn)];
    for (; left < long; left += gap) out.push({ at: [p[0] + ux * left + uy * reach, p[1] + uy * left - ux * reach], way: [ux, uy] });
    left -= long;
  });
  return out;
}

interface Span {
  mid: Vec;
  far: number;
}

function spanOf(hull: Vec[]): Span {
  const mid = centroid(hull);
  return { mid, far: Math.max(...hull.map((p) => dist(p, mid))) };
}

/** Whether a spot is well inside someone else's ring. There can be a hundred bits of line alight, so mostly by the middle alone. */
function covers({ hull, reach }: Heat, { mid, far }: Span, x: number, y: number): boolean {
  const d = Math.hypot(x - mid[0], y - mid[1]);
  if (d < reach - 0.02) return true;
  return d < reach + far && away([x, y], hull) < reach - 0.02;
}

/** How far a spot is from a convex outline, 0 inside it. */
function away(p: Vec, hull: Vec[]): number {
  const inside = hull.length > 2 && hull.every(([x, y], i) => {
    const [a, b] = hull[(i + 1) % hull.length];
    return (a - x) * (p[1] - y) - (b - y) * (p[0] - x) >= 0;
  });
  return inside ? 0 : dist(p, nearestOnPath(p, [...hull, hull[0]]));
}

// --------------------------------------------------------------- the eggs

/** The eggs, how warm each has got, and the shells of those that are out. */
export function paintHatching(ctx: Ctx, game: Game, clock: number, pose: Pose): void {
  const { hatching } = game;
  if (!hatching) return;
  for (const pass of ['shadow', 'body'] as const) {
    for (const e of hatching.eggs) {
      if (!hatching.waits(e)) continue;
      const p = game.pose(e.piece, pose);
      const r = (e.body.getFixtureList()!.getShape() as CircleShape).getRadius();
      ctx.save();
      ctx.translate(p.x + (pass === 'shadow' ? SH[0] : 0), p.y + (pass === 'shadow' ? SH[1] : 0));
      if (pass === 'body') paintMeter(ctx, e, r);
      // It rocks now and then while it is getting warm, and more towards the end.
      const beat = Math.max(0, Math.sin(hatching.time * 4.5));
      ctx.rotate(p.a + (e.by && clock ? 0.05 + 0.1 * (e.warmed / e.needs) : 0) * beat * Math.sin(hatching.time * 32));
      if (pass === 'shadow') {
        eggPath(ctx, r);
        ctx.fillStyle = COLORS.shadow;
        ctx.fill();
      } else paintHatcher(ctx, r, e.warmed / e.needs, clock);
      ctx.restore();
    }
  }
}

/** A ring around the egg that fills up, once it has been warm at all. */
function paintMeter(ctx: Ctx, e: Clutch, r: number): void {
  if (!e.warmed) return;
  const far = r + 0.17;
  const arc = (from: number, to: number, color: string, width: number) => {
    ctx.beginPath();
    ctx.arc(0, 0, far, from, to, true);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  ctx.lineCap = 'butt';
  arc(TAU, 0, P.eye, 0.17);
  arc(TAU, 0, P.cream, 0.1);
  arc(Math.PI / 2, Math.PI / 2 - TAU * Math.min(0.9999, e.warmed / e.needs), H.fill, 0.1);
  ctx.lineCap = 'round';
}

/** The jagged edge of the window, in radii, for a window about one wide. */
const JAGS: Vec[] = [[0.98, 0.1], [0.66, 0.36], [0.72, 0.78], [0.3, 0.68], [0, 1.02], [-0.34, 0.7], [-0.78, 0.74], [-0.68, 0.3], [-1, 0.02], [-0.7, -0.3], [-0.74, -0.74], [-0.28, -0.68], [0.04, -1], [0.34, -0.66], [0.8, -0.72], [0.66, -0.28]];

/** The egg itself, in its own frame. `done` is how far along it is, 0..1. */
export function paintHatcher(ctx: Ctx, r: number, done: number, clock: number): void {
  ctx.save();
  eggPath(ctx, r);
  ctx.fillStyle = BLUE.shell;
  ctx.fill();
  ctx.clip();
  ctx.scale(r, r);
  ctx.beginPath();
  ctx.rect(-1, -1, 2, 2);
  ctx.ellipse(-0.16, 0.16, 0.86, 1.02, 0.1, 0, TAU, true);
  ctx.fillStyle = BLUE.shade;
  ctx.fill('evenodd');
  ctx.fillStyle = BLUE.speck;
  for (const [x, y, size] of [[-0.5, -0.56, 0.1], [0.02, -0.74, 0.09], [0.48, -0.52, 0.08], [0.1, 0.8, 0.08], [-0.66, 0.02, 0.07], [0.7, -0.08, 0.07]]) {
    ctx.beginPath();
    ctx.arc(x, y, size, 0, TAU);
    ctx.fill();
  }

  // Cracks run out from the window as it gets warm.
  const wide = 0.44 + 0.2 * done;
  const [cx, cy] = [0, 0.1];
  if (done > 0.12) {
    ctx.beginPath();
    [0.4, 2.5, 4.2, 5.4, 1.5].forEach((a, i) => {
      const long = Math.min(1, Math.max(0, done * 6 - i)) * 0.6;
      if (!long) return;
      ctx.moveTo(cx + Math.cos(a) * wide * 0.8, cy + Math.sin(a) * wide * 0.8);
      for (const [k, side] of [[0.4, 0.13], [0.7, -0.13], [1, 0.06]]) {
        const d = wide * 0.8 + long * k;
        ctx.lineTo(cx + Math.cos(a) * d - Math.sin(a) * side, cy + Math.sin(a) * d + Math.cos(a) * side);
      }
    });
    ctx.strokeStyle = BLUE.edge;
    ctx.lineWidth = 0.09;
    ctx.lineJoin = 'miter';
    ctx.stroke();
  }

  // The window, and who lives there.
  ctx.beginPath();
  JAGS.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](cx + x * wide * 1.18, cy + y * wide));
  ctx.closePath();
  ctx.fillStyle = H.hole;
  ctx.strokeStyle = BLUE.edge;
  ctx.lineWidth = 0.1;
  ctx.stroke();
  ctx.fill();
  ctx.clip();
  const dot = (x: number, y: number, rx: number, ry: number, color: string) => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
  };
  dot(cx, cy - 0.2, 0.5 + 0.1 * done, 0.52 + 0.1 * done, P.chick);
  const blink = clock % 3.4 > 3.26;
  for (const side of [-1, 1]) {
    dot(cx + side * 0.21, cy + 0.08, 0.17, blink ? 0.04 : 0.19, blink ? P.eye : '#fff');
    if (!blink) dot(cx + side * 0.18, cy + 0.07, 0.095, 0.12, P.eye);
  }
  ctx.beginPath();
  ctx.moveTo(cx - 0.13, cy - 0.12);
  ctx.lineTo(cx, cy - 0.33);
  ctx.lineTo(cx + 0.13, cy - 0.12);
  ctx.closePath();
  ctx.fillStyle = P.chickBeak;
  ctx.fill();
  ctx.restore();

  eggPath(ctx, r);
  ctx.strokeStyle = BLUE.edge;
  ctx.lineWidth = 0.055;
  ctx.stroke();
}

/** The two halves of the shell fly apart, and fade. `still` has them lie to either side, for people who prefer less movement. */
export function paintShells(ctx: Ctx, game: Game, still: boolean): void {
  const { hatching } = game;
  if (!hatching?.bursting) return;
  for (const { shell } of hatching.eggs) {
    if (!shell || hatching.time - shell.at >= SHELL_TIME) continue;
    const age = (hatching.time - shell.at) / SHELL_TIME;
    const t = still ? 0.5 : age;
    ctx.save();
    ctx.globalAlpha = Math.min(1, 2.4 * (1 - age));
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(shell.x + side * (0.35 + 0.75 * t), shell.y + 1.3 * t - 1.9 * t * t);
      ctx.rotate(side * (Math.PI / 2 + 2.2 * t));
      ctx.scale(shell.r, shell.r);
      halfShell(ctx, BLUE);
      ctx.restore();
    }
    ctx.restore();
  }
}

