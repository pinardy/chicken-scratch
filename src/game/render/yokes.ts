import { Vec2 } from 'planck';
import type { Game, PieceInstance, Pose } from '../engine';
import { dist, lerp, pathLength } from '../geometry';
import { lessMotion } from '../motion';
import { fallAt } from '../planets';
import { turnOf } from '../turns';
import type { Vec } from '../types';
import { PARTING, SMOULDER, type Yoke, type Yokes } from '../yokes';
import { COLORS, TAU, type Overlay } from './theme';

/*
 * The string between two hens: knitted, with a bow where it leaves either of them. Where there is slack it sags, as far down as there is room,
 * and when it is taut it is a straight and thinner line from corner to corner, and shivers for a moment when it has just run out.
 */

/** As wide as it is loose and taut (m). */
const WIDE = 0.13;
const THIN = 0.095;
/** Each pair has a colour of its own: edge, wool and stitches. */
const WOOL: ReadonlyArray<readonly [string, string, string]> = [
  ['#8a2c3a', '#d9596a', '#fbe3d6'],
  ['#27566b', '#4f9ab5', '#e3f3f2'],
];
/** One stitch to so many metres. */
const STITCH = 0.14;
/** How finely it sags, and how far above what it lies on (m). */
const FINE = 0.16;
const LIES = 0.06;
/** How far it shivers (m), and how often a second. */
const SHIVER = 0.07;
const BEATS = 9;
/** What is left on either of them once it has parted (m). */
const TAIL = 0.55;

/** On the backdrop, which is painted once: what never moves. There is nothing of a string there. */
export function paintYokesStatic(_ctx: CanvasRenderingContext2D, _game: Game): void {}

/** Behind the pieces: the shadow. */
export function paintYokesBack(ctx: CanvasRenderingContext2D, game: Game, overlay: Overlay, pose: Pose): void {
  ctx.save();
  ctx.translate(0.07, -0.09);
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const y of game.yokes!.yokes) {
    if (y.parted) continue;
    trace(ctx, wayOf(game, y, overlay, pose).points);
    ctx.strokeStyle = COLORS.shadow;
    ctx.lineWidth = THIN;
    ctx.stroke();
  }
  ctx.restore();
}

/** In front of the pieces and of what has been drawn. */
export function paintYokes(ctx: CanvasRenderingContext2D, game: Game, overlay: Overlay, pose: Pose): void {
  const yokes = game.yokes!;
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  yokes.yokes.forEach((y, i) => {
    const wool = WOOL[i % WOOL.length];
    if (y.parted) return paintTails(ctx, game, y, wool, pose);
    const { points, slack } = wayOf(game, y, overlay, pose);
    paintWool(ctx, points, wool, slack > 0.05 ? WIDE : THIN);
    if (y.lit) paintSpark(ctx, y.lit.at, (yokes.time - y.lit.since) / SMOULDER, lessMotion() ? 0 : overlay.clock);
    bow(ctx, points[0], points[1], sizeOf(y.a), wool);
    bow(ctx, points[points.length - 1], points[points.length - 2], sizeOf(y.b), wool);
  });
  ctx.restore();
}

/** Where it runs this frame, from rim to rim, and how much of it there is to spare. */
function wayOf(game: Game, y: Yoke, overlay: Overlay, pose: Pose): { points: Vec[]; slack: number } {
  const yokes: Yokes = game.yokes!;
  const stops = yokes.pathOf(y, (p) => {
    game.pose(p, pose);
    return [pose.x, pose.y];
  });
  const long = pathLength(stops);
  const slack = Math.max(0, y.length - long);
  const last = stops.length - 1;
  // It is tied round her middle, and comes out from behind her feathers.
  const reach = (p: PieceInstance, next: Vec): number => Math.min(rimOf(p), dist(next, [p.body.getPosition().x, p.body.getPosition().y]) / 2);
  const [from, to] = [lerp(stops[0], stops[1], share(reach(y.a, stops[1]), stops[0], stops[1])), lerp(stops[last], stops[last - 1], share(reach(y.b, stops[last - 1]), stops[last], stops[last - 1]))];
  stops[0] = from;
  stops[last] = to;
  const shiver = overlay.clock === 0 || lessMotion() ? 0 : SHIVER * Math.max(0, 1 - (yokes.time - y.tugged) / PARTING);
  if (slack < 0.02 && !shiver) return { points: stops, slack };
  const points: Vec[] = [from];
  for (let i = 1; i <= last; i++) {
    const [p, q] = [stops[i - 1], stops[i]];
    const l = dist(p, q);
    const n = Math.max(2, Math.ceil(l / FINE));
    const spare = slack * (l / (long || 1));
    // The hang of a string with this much to spare, and if that is a lot, straight down and up again.
    const deep = Math.min(Math.sqrt(0.375 * l * spare), (l + spare) / 2);
    const wave = shiver * Math.min(1, l / 2) * Math.sin(yokes.time * BEATS * TAU);
    for (let k = 1; k < n; k++) {
      const t = k / n;
      const at = lerp(p, q, t);
      const f = fallAt(game.world, ...at);
      const g = (Math.hypot(f.x, f.y) || 1) * (turnOf(y.a.body) < 0 && turnOf(y.b.body) < 0 ? -1 : 1);
      const [dx, dy]: Vec = [f.x / g, f.y / g];
      const sag = deep > 0.01 ? room(game, at, [dx, dy], deep * 4 * t * (1 - t)) : 0;
      const s = wave * Math.sin(Math.PI * t);
      points.push([at[0] + dx * sag - ((q[1] - p[1]) / (l || 1)) * s, at[1] + dy * sag + ((q[0] - p[0]) / (l || 1)) * s]);
    }
    points.push(q);
  }
  return { points, slack };
}

/** How far down it can hang from here before it lies on something. */
function room(game: Game, [x, y]: Vec, [dx, dy]: Vec, most: number): number {
  let share = 1;
  const far = most + LIES;
  game.world.rayCast(new Vec2(x, y), new Vec2(x + dx * far, y + dy * far), (f, _at, _normal, t) => {
    if (f.isSensor() || !f.getBody().isActive() || game.yokes!.of(f.getBody())) return -1;
    share = t;
    return t;
  });
  return share === 1 ? most : Math.max(0, share * far - LIES);
}

const share = (far: number, p: Vec, q: Vec): number => Math.min(0.5, far / (dist(p, q) || 1));
const rimOf = ({ body }: PieceInstance): number => (body.getFixtureList()?.getShape().getRadius() ?? 0.45) * 0.86;
const sizeOf = ({ body }: PieceInstance): number => 0.35 + 0.65 * ((body.getFixtureList()?.getShape().getRadius() ?? 0.45) / 0.45);

function trace(ctx: CanvasRenderingContext2D, points: Vec[]): void {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
}

function paintWool(ctx: CanvasRenderingContext2D, points: Vec[], [edge, fill, stitch]: readonly [string, string, string], wide: number): void {
  trace(ctx, points);
  ctx.strokeStyle = edge;
  ctx.lineWidth = wide;
  ctx.stroke();
  ctx.strokeStyle = fill;
  ctx.lineWidth = wide - 0.045;
  ctx.stroke();
  // Little vees all the way along, as in a row of knitting.
  ctx.beginPath();
  const half = wide / 2 - 0.025;
  let due = STITCH / 2;
  for (let i = 1; i < points.length; i++) {
    const [p, q] = [points[i - 1], points[i]];
    const d = dist(p, q);
    if (!d) continue;
    const [ux, uy] = [(q[0] - p[0]) / d, (q[1] - p[1]) / d];
    for (; due < d; due += STITCH) {
      const [x, y] = [p[0] + ux * due, p[1] + uy * due];
      ctx.moveTo(x - ux * 0.035 - uy * half, y - uy * 0.035 + ux * half);
      ctx.lineTo(x + ux * 0.02, y + uy * 0.02);
      ctx.lineTo(x - ux * 0.035 + uy * half, y - uy * 0.035 - ux * half);
    }
    due -= d;
  }
  ctx.strokeStyle = stitch;
  ctx.lineWidth = 0.026;
  ctx.stroke();
}

/** A bow on her side, where the string comes out. */
function bow(ctx: CanvasRenderingContext2D, [x, y]: Vec, next: Vec, size: number, [edge, fill, stitch]: readonly [string, string, string]): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(next[1] - y, next[0] - x));
  ctx.scale(size, size);
  ctx.fillStyle = fill;
  ctx.strokeStyle = edge;
  ctx.lineWidth = 0.04;
  for (const s of [1, -1]) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-0.17, s * 0.1, -0.14, s * 0.3, 0.01, s * 0.27);
    ctx.bezierCurveTo(0.13, s * 0.25, 0.12, s * 0.1, 0, 0);
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(0, 0, 0.075, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-0.015, 0.02, 0.022, 0, TAU);
  ctx.fillStyle = stitch;
  ctx.fill();
  ctx.restore();
}

/** Once it has parted there is a bit of it left on both, which hangs down and curls up at the end. */
function paintTails(ctx: CanvasRenderingContext2D, game: Game, y: Yoke, wool: readonly [string, string, string], pose: Pose): void {
  const since = game.yokes!.time - y.parted!.time;
  const fresh = Math.max(0, 1 - since / PARTING);
  [y.a, y.b].forEach((p, i) => {
    if (!p.body.isActive()) return;
    game.pose(p, pose);
    const { x, y: top } = pose;
    const f = fallAt(game.world, x, top);
    const g = (Math.hypot(f.x, f.y) || 1) * (turnOf(p.body) < 0 ? -1 : 1);
    const [dx, dy] = [f.x / g, f.y / g];
    const way = i ? -1 : 1;
    const r = rimOf(p);
    // Out at the side towards the other one, and down from there.
    const at: Vec = [x + way * r * 0.8 * -dy, top + way * r * 0.8 * dx];
    const long = Math.min(TAIL, y.parted!.left[i]) * (1 + 0.6 * fresh);
    const points: Vec[] = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      const [side, down] = [way * (0.18 * Math.sin(t * 2.4) + fresh * t * 0.4), t * long * (1 - fresh * 0.6) * 0.55];
      points.push([at[0] - dy * side + dx * down, at[1] + dx * side + dy * down]);
    }
    paintWool(ctx, points, wool, THIN);
    bow(ctx, at, [at[0] - dy * way, at[1] + dx * way], sizeOf(p), wool);
  });
}

/** It is alight here. */
function paintSpark(ctx: CanvasRenderingContext2D, [x, y]: Vec, t: number, clock: number): void {
  const r = 0.1 + 0.08 * t + (clock ? 0.02 * Math.sin(clock * 30) : 0);
  for (const [color, size] of [['#e8622c', 1], ['#ffc94d', 0.6]] as const) {
    ctx.beginPath();
    ctx.arc(x, y, r * size, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
  }
}
