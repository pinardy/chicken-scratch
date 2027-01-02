import { POP_TIME, type Copy, type Plan } from '../clones';
import type { Game, Pose } from '../engine';
import { dist, lerp, pathLength } from '../geometry';
import { lessMotion } from '../motion';
import { middleOf, reachOf } from '../swap';
import type { Vec } from '../types';
import { outlineOf } from '../whistle';
import { rim } from './swap';
import { COLORS, TAU, strokeMark, type Overlay } from './theme';

/*
 * How doubling looks. With it in hand, everything there could be two of has a dashed rim. While the finger is down, a pale second one shows
 * where it would be, or a cross says that there is no room. A copy pops out with a few short strokes round it, and has a tag with a 2 on it
 * from then on.
 */

/** How big the tag is, on things that are big enough for it. */
const TAG = 0.17;
/** How many strokes there are round a pop. */
const RAYS = 9;

/** On the backdrop, which is painted once: what never moves. There is nothing of it there. */
export function paintClonesStatic(_ctx: CanvasRenderingContext2D, _game: Game): void {}

/** Behind the pieces, so that only what sticks out is seen of it: a rim around all there could be two of. */
export function paintClonesBack(ctx: CanvasRenderingContext2D, { clones, status }: Game, _overlay: Overlay, _pose: Pose): void {
  if (!clones?.inHand || (status !== 'ready' && status !== 'running')) return;
  ctx.save();
  for (const thing of clones.candidates()) if (thing.body !== clones.aim?.thing.body) rim(ctx, thing, [0.2, 0.16], COLORS.ink);
  if (clones.aim?.thing.body.isActive()) rim(ctx, clones.aim.thing, [], COLORS.mark);
  ctx.restore();
}

/** The thing once more, pale and with a dashed edge, where the second one would be. */
function ghost(ctx: CanvasRenderingContext2D, { thing: { body }, at, want }: Plan): void {
  const { x, y } = at ?? want;
  const [c, s] = [Math.cos(body.getAngle()), Math.sin(body.getAngle())];
  const path = () => {
    ctx.beginPath();
    for (let f = body.getFixtureList(); f; f = f.getNext()) {
      if (f.isSensor()) continue;
      const { points, r } = outlineOf(f);
      const spots = points.map(([px, py]): Vec => [x + px * c - py * s, y + px * s + py * c]);
      if (spots.length === 1) {
        ctx.moveTo(spots[0][0] + r, spots[0][1]);
        ctx.arc(spots[0][0], spots[0][1], r, 0, TAU);
        continue;
      }
      spots.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
      ctx.closePath();
    }
  };
  path();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = at ? COLORS.mark : COLORS.deny;
  ctx.lineWidth = 0.16;
  ctx.setLineDash([0.22, 0.12]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = at ? COLORS.goalHalo : COLORS.deny;
  ctx.globalAlpha *= at ? 0.85 : 0.3;
  ctx.fill();
  ctx.globalAlpha /= at ? 0.85 : 0.3;
  if (!at) cross(ctx, [x, y]);
}

function cross(ctx: CanvasRenderingContext2D, [x, y]: Vec): void {
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(x - 0.22, y - side * 0.22);
    ctx.lineTo(x + 0.22, y + side * 0.22);
  }
  ctx.lineCap = 'round';
  ctx.strokeStyle = COLORS.goalHalo;
  ctx.lineWidth = 0.24;
  ctx.stroke();
  ctx.strokeStyle = COLORS.deny;
  ctx.lineWidth = 0.12;
  ctx.stroke();
}

/** A 2 that is this high, standing upright. Only the path. */
function two(ctx: CanvasRenderingContext2D, [x, y]: Vec, h: number): void {
  const r = 0.27 * h;
  ctx.moveTo(x - r, y + h / 2 - r);
  ctx.arc(x, y + h / 2 - r, r, Math.PI, -0.6, true);
  ctx.lineTo(x - r * 1.05, y - h / 2);
  ctx.lineTo(x + r * 1.1, y - h / 2);
}

function tag(ctx: CanvasRenderingContext2D, at: Vec, r: number): void {
  ctx.beginPath();
  ctx.arc(at[0], at[1], r, 0, TAU);
  ctx.fillStyle = COLORS.goalHalo;
  ctx.fill();
  ctx.strokeStyle = COLORS.inkEdge;
  ctx.lineWidth = 0.22 * r;
  ctx.stroke();
  ctx.beginPath();
  two(ctx, at, 1.15 * r);
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.lineWidth = 0.27 * r;
  ctx.stroke();
}

/** Where its tag is, in the frame of its body: in the middle, and halfway along a line. */
function tagSpot({ shape }: Copy): Vec {
  if (!shape) return [0, 0];
  const { points } = shape;
  let left = pathLength(points) / 2;
  for (let i = 1; i < points.length; i++) {
    const long = dist(points[i - 1], points[i]);
    if (long >= left && long > 0) return lerp(points[i - 1], points[i], left / long);
    left -= long;
  }
  return points[0];
}

/** In front of the pieces and of what has been drawn: the tags, the pop, and what a tap would do. */
export function paintClones(ctx: CanvasRenderingContext2D, game: Game, _overlay: Overlay, pose: Pose): void {
  const { clones, status } = game;
  if (!clones) return;
  ctx.save();
  for (const copy of clones.copies) {
    const { piece, shape, body, time, r } = copy;
    if (!body.isActive() || shape?.gone) continue;
    game.pose((piece ?? shape)!, pose);
    const [lx, ly] = tagSpot(copy);
    const [c, s] = [Math.cos(pose.a), Math.sin(pose.a)];
    const at: Vec = [pose.x + lx * c - ly * s, pose.y + lx * s + ly * c];
    tag(ctx, at, shape ? TAG : Math.min(TAG, 0.62 * r));
    const t = (clones.time - time) / POP_TIME;
    if (t < 0 || t >= 1) continue;
    const [mx, my] = middleOf(body);
    const from = reachOf(body) + 0.1 + (lessMotion() ? 0.1 : 0.3 * t);
    ctx.beginPath();
    for (let i = 0; i < RAYS; i++) {
      const a = (i / RAYS) * TAU + 0.35;
      const long = i % 2 ? 0.16 : 0.26;
      ctx.moveTo(mx + from * Math.cos(a), my + from * Math.sin(a));
      ctx.lineTo(mx + (from + long) * Math.cos(a), my + (from + long) * Math.sin(a));
    }
    ctx.globalAlpha = Math.min(1, 2.2 * (1 - t));
    strokeMark(ctx, 0.09, 'ink');
    ctx.globalAlpha = 1;
  }
  const { aim } = clones;
  if (aim && clones.inHand && (status === 'ready' || status === 'running') && !clones.whyNot(aim.thing)) ghost(ctx, clones.plan(aim.thing, aim.side));
  ctx.restore();
}

/** In a hint: a ring around what is to be tapped, and a tag that says what comes of it. */
export function paintCloneHint(ctx: CanvasRenderingContext2D, at: Vec): void {
  ctx.save();
  ctx.setLineDash([0.16, 0.12]);
  ctx.beginPath();
  ctx.arc(at[0], at[1], 0.42, 0, TAU);
  strokeMark(ctx, 0.07, 'ink');
  ctx.setLineDash([]);
  tag(ctx, [at[0] + (at[0] > 9 ? -0.42 : 0.42), at[1] + 0.42], 0.24);
  ctx.restore();
}

/** In the picture to share: where the player tapped, two rings in each other. Only the path. */
export function cloneTrace(ctx: CanvasRenderingContext2D, [x, y]: Vec): void {
  for (const side of [-1, 1]) {
    ctx.moveTo(x + side * 0.2 + 0.36, y);
    ctx.arc(x + side * 0.2, y, 0.36, 0, TAU);
  }
}
