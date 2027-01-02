import type { Body } from 'planck';
import type { Game, Pose } from '../engine';
import { lessMotion } from '../motion';
import { TRIP_TIME, type Past } from '../rewind';
import type { Vec } from '../types';
import { outlineOf } from '../whistle';
import { COLORS, TAU, strokeMark, type Overlay } from './theme';

/*
 * How a rewind looks. With the rewind in hand, everything that can be sent back has a dashed rim, and a line of dashes runs from it
 * along the way it came to where it would go: there it stands once more, as thin as paper. A bead on the line is a whole second. When
 * something has been sent back, it is seen to run back along that way for a moment, and when there was no room, a crossed ring.
 */

const RIM = 0.12;
/** Steps from one place on a way to the next: a tenth of a second. */
const EVERY = 6;
/** Farther than this in one go (m), on top of what its speed made of it, it didn't go but jumped: through a burrow, say. Nothing is drawn there. */
const JUMP = 0.5;

/** On the backdrop, which is painted once: what never moves. There is nothing of a rewind there. */
export function paintRewindsStatic(_ctx: CanvasRenderingContext2D, _game: Game): void {}

/** All that is solid of it, as one path, standing there. */
function outline(ctx: CanvasRenderingContext2D, body: Body, { x, y, a }: Pose): void {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  for (let f = body.getFixtureList(); f; f = f.getNext()) {
    if (f.isSensor()) continue;
    const { points, r } = outlineOf(f);
    const at = points.map(([px, py]): Vec => [x + px * c - py * s, y + px * s + py * c]);
    if (at.length === 1) {
      ctx.moveTo(at[0][0] + r, at[0][1]);
      ctx.arc(at[0][0], at[0][1], r, 0, TAU);
      continue;
    }
    at.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath();
  }
}

const poseOf = (body: Body): Pose => ({ x: body.getPosition().x, y: body.getPosition().y, a: body.getAngle() });

/** Where its middle was on the way. A line is drawn by its middle, whatever point its place is reckoned from. */
function middles(body: Body, way: Past[]): Vec[] {
  const { x, y } = body.getLocalCenter();
  return way.map((p) => [p.x + x * Math.cos(p.a) - y * Math.sin(p.a), p.y + x * Math.sin(p.a) + y * Math.cos(p.a)]);
}

/** The line along a way, latest place first. Only the path. */
function trail(ctx: CanvasRenderingContext2D, at: Vec[], way: Past[]): void {
  at.forEach(([x, y], i) => {
    const far = i && Math.hypot(x - at[i - 1][0], y - at[i - 1][1]);
    const speed = Math.hypot(way[i].vx, way[i].vy);
    if (!i || far > JUMP + (2 * speed * EVERY) / 60) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
}

/** Somebody who isn't there, or not any more. */
function ghost(ctx: CanvasRenderingContext2D, body: Body, at: Pose, alpha: number): void {
  ctx.save();
  ctx.beginPath();
  outline(ctx, body, at);
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = COLORS.goalHalo;
  ctx.fill();
  ctx.globalAlpha = Math.min(1, ctx.globalAlpha * 2);
  ctx.setLineDash([0.14, 0.1]);
  ctx.strokeStyle = COLORS.inkEdge;
  ctx.lineWidth = 0.06;
  ctx.stroke();
  ctx.restore();
}

function cross(ctx: CanvasRenderingContext2D, [x, y]: Vec): void {
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(x, y, 0.34, 0, TAU);
  ctx.moveTo(x - 0.24, y + 0.24);
  ctx.lineTo(x + 0.24, y - 0.24);
  ctx.strokeStyle = COLORS.goalHalo;
  ctx.lineWidth = 0.2;
  ctx.stroke();
  ctx.strokeStyle = COLORS.deny;
  ctx.lineWidth = 0.1;
  ctx.stroke();
}

/** Behind the pieces: with the rewind in hand, who can be sent back, along which way, and where to. */
export function paintRewindsBack(ctx: CanvasRenderingContext2D, { rewinds, status }: Game, _overlay: Overlay, _pose: Pose): void {
  if (!rewinds?.inHand || status !== 'running') return;
  ctx.save();
  ctx.lineJoin = 'round';
  for (const thing of rewinds.candidates()) {
    const { body } = thing;
    const way = rewinds.wayOf(body, EVERY);
    const at = middles(body, way);
    const to = rewinds.plan(thing);
    ghost(ctx, body, { ...way[way.length - 1], ...(to && { x: to.x, y: to.y }) }, 0.5);
    ctx.lineCap = 'butt';
    ctx.setLineDash([0.16, 0.12]);
    ctx.beginPath();
    trail(ctx, at, way);
    strokeMark(ctx, 0.05, 'ink');
    ctx.setLineDash([]);
    ctx.beginPath();
    for (let i = 60 / EVERY; i < at.length - 1; i += 60 / EVERY) {
      ctx.moveTo(at[i][0] + 0.07, at[i][1]);
      ctx.arc(at[i][0], at[i][1], 0.07, 0, TAU);
    }
    ctx.fillStyle = COLORS.ink;
    strokeMark(ctx, 0.05, 'ink');
    ctx.fill();
    ctx.beginPath();
    outline(ctx, body, poseOf(body));
    ctx.setLineDash([0.2, 0.16]);
    for (const [colour, wide] of [
      [COLORS.inkEdge, 0.1],
      [COLORS.ink, 0],
    ] as const) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = 2 * RIM + wide;
      ctx.stroke();
    }
    if (!to) cross(ctx, at[at.length - 1]);
  }
  ctx.restore();
}

/** Two arrow heads one behind the other that point back, as on a tape deck. Only the path. */
function back(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  for (const at of [-size, 0]) {
    ctx.moveTo(x + at, y);
    ctx.lineTo(x + at + size, y + size * 0.8);
    ctx.lineTo(x + at + size, y - size * 0.8);
    ctx.closePath();
  }
}

/** In front of the pieces and of what has been drawn: who has just been sent back runs back along the way, and a cross where there was no room. */
export function paintRewinds(ctx: CanvasRenderingContext2D, { rewinds, status }: Game, _overlay: Overlay, _pose: Pose): void {
  if (!rewinds) return;
  ctx.save();
  ctx.lineJoin = 'round';
  if (status === 'running' && rewinds.refused) cross(ctx, rewinds.refused);
  const still = lessMotion();
  for (const { body, way, time } of rewinds.trips) {
    const t = (rewinds.time - time) / TRIP_TIME;
    if (t < 0 || t >= 1 || !body.isActive()) continue;
    ctx.globalAlpha = Math.min(1, 2 * (1 - t));
    const at = middles(body, way);
    ctx.setLineDash([0.16, 0.12]);
    ctx.beginPath();
    trail(ctx, at, way);
    strokeMark(ctx, 0.05, 'ink');
    // Quick at first, as it has a long way to go, and it has to be there before the line is gone.
    const now = still ? 0 : Math.min(1, 1.5 * t) * (way.length - 1);
    for (let i = 0; i < 3 && !still; i++) {
      const k = Math.round(now - i * 1.6);
      if (k >= 0 && k < way.length - 1) ghost(ctx, body, way[k], 0.55 - 0.15 * i);
    }
    if (still) ghost(ctx, body, way[0], 0.5);
    const [x, y] = at[Math.round(now)];
    ctx.setLineDash([]);
    ctx.beginPath();
    back(ctx, x, y, 0.24);
    strokeMark(ctx, 0.08, 'ink');
    ctx.fillStyle = COLORS.mark;
    ctx.fill();
  }
  ctx.restore();
}

/** In a hint: a ring around what is to be tapped, and the sign that is on the button. */
export function paintRewindHint(ctx: CanvasRenderingContext2D, [x, y]: Vec): void {
  const r = 0.7;
  ctx.save();
  ctx.setLineDash([0.22, 0.171]);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  strokeMark(ctx, 0.08);
  ctx.setLineDash([]);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  back(ctx, x + (x > 8.6 ? -1 : 1) * 0.72, y + 0.72, 0.24);
  strokeMark(ctx, 0.1);
  ctx.fillStyle = COLORS.goal;
  ctx.fill();
  ctx.restore();
}

/** In the picture to share: where the player tapped. Only the path. */
export function rewindTrace(ctx: CanvasRenderingContext2D, [x, y]: Vec): void {
  ctx.moveTo(x + 0.55, y);
  ctx.arc(x, y, 0.55, 0, TAU);
  back(ctx, x, y, 0.26);
}
