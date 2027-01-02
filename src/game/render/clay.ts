import { DUST_TIME } from '../clay';
import type { DrawnShape, Game, Pose } from '../engine';
import { dist, pathLength } from '../geometry';
import { lessMotion } from '../motion';
import { STROKE_W } from '../stroke';
import type { InkChoice, Vec } from '../types';
import { COLORS, INK_INSET, INK_LOOKS, TAU, inkLook, type InkLook, type Overlay } from './theme';

/*
 * Clay ink. Wet it is dark and it glistens; dry it is pale, dull and full of fine cracks. It dries from its ends towards the middle, so
 * that what is left of the dark part says how long it stays soft. Once the two halves have met it is hard, and dust comes off it.
 */

type Ctx = CanvasRenderingContext2D;

/** Fresh from the pen. */
export const WET_CLAY: InkLook = { edge: '#37190e', fill: '#7b3f26', shine: { color: '#e9b596', width: 0.03, dash: [0.22, 0.34] } };
const DRY_CLAY = INK_LOOKS.clay;
/** What the line in the hand looks like. */
export const freshLook = (ink: InkChoice): InkLook => (ink === 'clay' ? WET_CLAY : inkLook(ink));

const DUST = '#f0d3bd';
/** A puff to every so much of a line (m), but no more than this many. */
const PUFF_GAP = 0.45;
const PUFFS = 14;

/** On the backdrop, which is painted once: what never moves. */
export function paintClayStatic(_ctx: Ctx, _game: Game): void {}

/** Behind the pieces. */
export function paintClayBack(_ctx: Ctx, _game: Game, _overlay: Overlay, _pose: Pose): void {}

/** In front of the pieces and of what has been drawn: the dust off what has just hardened. */
export function paintClay(ctx: Ctx, game: Game, _overlay: Overlay, pose: Pose): void {
  const { clay } = game;
  if (!clay) return;
  for (const { shape, at } of clay.dust) {
    const t = (clay.time - at) / DUST_TIME;
    if (t >= 1 || shape.gone || shape.rope) continue;
    const p = game.pose(shape, pose);
    const puffs = Math.min(PUFFS, Math.max(2, Math.round(pathLength(shape.points) / PUFF_GAP)));
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    ctx.globalAlpha = 0.75 * (1 - t);
    ctx.fillStyle = DUST;
    const spots = spread(shape.points, puffs);
    spots.forEach(([x, y], i) => {
      // To either side by turns.
      const next = spots[i + 1] ?? spots[i - 1] ?? [x + 1, y];
      const d = dist([x, y], next) || 1;
      const side = (i % 2 ? 1 : -1) * (lessMotion() ? 0.14 : 0.08 + 0.26 * t * (2 - t));
      ctx.beginPath();
      ctx.arc(x - ((next[1] - y) / d) * side, y + ((next[0] - x) / d) * side, 0.05 + 0.05 * t, 0, TAU);
      ctx.fill();
    });
    ctx.restore();
  }
}

/** A line that is still soft. With a `shadow` offset, only its shadow. False if it isn't one, and then somebody else paints it. */
export function paintSoftClay(ctx: Ctx, game: Game, d: DrawnShape, pose: Pose, shadow?: Vec): boolean {
  const wet = d.rope?.clay;
  if (!wet) return false;
  const line = curve(nodesOf(game, d, pose), wet.ring);
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  const stroke = (from: number, to: number, color: string, width: number, dash: number[] = []) => {
    ctx.beginPath();
    for (let i = from; i <= to; i++) if (i > from) ctx.lineTo(...line[i]); else ctx.moveTo(...line[i]);
    ctx.setLineDash(dash);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  const last = line.length - 1;
  if (shadow) {
    ctx.translate(...shadow);
    stroke(0, last, COLORS.shadow, STROKE_W);
    ctx.restore();
    return true;
  }
  const inner = STROKE_W - INK_INSET;
  stroke(0, last, WET_CLAY.edge, STROKE_W);
  stroke(0, last, WET_CLAY.fill, inner);
  // A bit of a tint all over as well, so that the whole of it gets lighter.
  ctx.globalAlpha = 0.45 * wet.dry;
  stroke(0, last, DRY_CLAY.fill, inner);
  ctx.globalAlpha = 1;
  const { color, width, dash } = WET_CLAY.shine!;
  stroke(0, last, color, width, dash);
  const far = pathLength(line) * 0.5 * wet.dry;
  const [head, tail] = [reach(line, far), last - reach([...line].reverse(), far)];
  for (const [from, to] of [[0, head], [tail, last]]) {
    if (to <= from) continue;
    stroke(from, to, DRY_CLAY.edge, STROKE_W);
    stroke(from, to, DRY_CLAY.fill, inner);
    const grain = DRY_CLAY.shine!;
    stroke(from, to, grain.color, grain.width, grain.dash);
  }
  ctx.restore();
  return true;
}

/** Where its bends are this frame. */
function nodesOf(game: Game, { rope }: DrawnShape, pose: Pose): Vec[] {
  const out: Vec[] = [];
  const put = ([x, y]: Vec) => {
    const [c, s] = [Math.cos(pose.a), Math.sin(pose.a)];
    out.push([pose.x + x * c - y * s, pose.y + x * s + y * c]);
  };
  rope!.links.forEach((l, i, { length }) => {
    game.pose(l, pose);
    put(l.a);
    if (i === length - 1) put(l.b);
  });
  return out;
}

/** The same, rounded off at the bends, in short steps. */
function curve(pts: Vec[], ring: boolean): Vec[] {
  const n = pts.length - 1;
  if (ring) pts[n] = pts[0];
  if (n < 2) return pts;
  const mid = (a: Vec, b: Vec): Vec => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const out: Vec[] = [ring ? mid(pts[n - 1], pts[0]) : pts[0]];
  for (let i = ring ? 0 : 1; i < n; i++) {
    const from = out[out.length - 1];
    const to = !ring && i === n - 1 ? pts[n] : mid(pts[i], pts[i + 1]);
    for (let k = 1; k <= 4; k++) {
      const t = k / 4;
      const u = 1 - t;
      out.push([u * u * from[0] + 2 * u * t * pts[i][0] + t * t * to[0], u * u * from[1] + 2 * u * t * pts[i][1] + t * t * to[1]]);
    }
  }
  return out;
}

/** The number of the last point that is no further along than this. */
function reach(line: Vec[], far: number): number {
  let i = 0;
  for (let gone = 0; i < line.length - 1; i++) if ((gone += dist(line[i], line[i + 1])) > far) break;
  return i;
}

/** So many spots, evenly along a line. */
function spread(points: Vec[], n: number): Vec[] {
  const step = pathLength(points) / n;
  const out: Vec[] = [];
  let due = step / 2;
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const d = dist(a, b);
    for (; due < d; due += step) out.push([a[0] + ((b[0] - a[0]) * due) / d, a[1] + ((b[1] - a[1]) * due) / d]);
    due -= d;
  }
  return out;
}
