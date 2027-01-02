import { SIMPLIFY_EPS } from '../engine';
import type { Game, Pose } from '../engine';
import { dist, nearestOnPath, pathLength, simplify } from '../geometry';
import { reflect } from '../mirror';
import { middleOf, wayOf, type Motor } from '../motorInk';
import type { Vec } from '../types';
import { COLORS, INK_LOOKS, TAU } from './theme';
import type { Overlay } from './theme';

/*
 * Motor ink. It has a hub where it turns, on the line itself or in the middle of a loop, and big arrows round that as long as it
 * isn't turning: while the board waits, while it is being drawn, and when something holds it up. Once it does turn that is plain to see,
 * by the stripes of the ink. Nothing here keeps time, so there is nothing to leave out for those who like less motion.
 */

type Ctx = CanvasRenderingContext2D;

const { edge } = INK_LOOKS.motor;
/** The yellow of the motors on hubs (gears.ts). */
const AMBER = '#f0b93a';
const DEEP = '#a86f10';
const HUB = 0.17;
/** A hub this far from the line (m) is in the empty middle of something round, and hangs there behind everything on thin spokes. */
const OFF = 0.12;
/** How far round an arrow goes (rad), how far outside a loop it is, and how little it can be from the middle (m). */
const SWEEP = 0.95;
const CLEAR = 0.24;
const LEAST = 0.42;

/** On the backdrop, which is painted once: what never moves. Nothing of this does. */
export function paintMotorsStatic(_ctx: Ctx, _game: Game): void {}

/** A line, where its middle is and which way it turns, all in the same frame. */
interface Seen {
  line: Vec[];
  at: Vec;
  way: number;
}

const seenOf = ({ shape, body, way }: Motor): Seen => ({ line: shape.points, at: [body.getLocalCenter().x, body.getLocalCenter().y], way });

function onEach(ctx: Ctx, game: Game, pose: Pose, paint: (seen: Seen, motor: Motor) => void): void {
  for (const m of game.motors!.motors()) {
    ctx.save();
    if (m.body === m.shape.body) {
      const p = game.pose(m.shape, pose);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
    } else {
      // What fire has parted from the rest of a line.
      ctx.translate(m.body.getPosition().x, m.body.getPosition().y);
      ctx.rotate(m.body.getAngle());
    }
    paint(seenOf(m), m);
    ctx.restore();
  }
}

const isHollow = ({ line, at }: Seen): boolean => dist(at, nearestOnPath(at, line)) > OFF;

/** Behind the pieces: the hub of a loop, so that whoever sits in there is in front of it. */
export function paintMotorsBack(ctx: Ctx, game: Game, _overlay: Overlay, pose: Pose): void {
  if (!game.motors) return;
  ctx.save();
  ctx.lineCap = 'round';
  onEach(ctx, game, pose, (seen) => {
    if (isHollow(seen)) spokes(ctx, seen);
  });
  ctx.restore();
}

/** In front of the pieces and of what has been drawn: the hub of a line, and which way each of them wants to go. */
export function paintMotors(ctx: Ctx, game: Game, _overlay: Overlay, pose: Pose): void {
  const { motors } = game;
  if (!motors) return;
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  const waiting = game.status === 'ready';
  onEach(ctx, game, pose, (seen, m) => {
    if (!isHollow(seen)) hub(ctx, seen.at, HUB);
    if (waiting || (game.status === 'running' && motors.isStuck(m))) arrows(ctx, seen, m.body.getAngle());
  });
  // The line in hand, and its reflection.
  if (game.stroke && game.strokeInk === 'motor' && (waiting || game.status === 'running')) {
    const line = simplify(game.stroke, SIMPLIFY_EPS);
    for (const each of game.mirror ? [line, reflect(line)] : [line]) {
      const way = wayOf(line) * (each === line ? 1 : -1);
      if (way) paintWay(ctx, { line: each, at: middleOf(each), way });
    }
  }
  ctx.restore();
}

/** For a hint: where the hub of this line will be, and which way round it goes, which is the way to draw it. */
export function paintMotorHint(ctx: Ctx, points: Vec[]): void {
  const way = wayOf(points);
  if (!way) return;
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  paintWay(ctx, { line: points, at: middleOf(points), way });
  ctx.restore();
}

function paintWay(ctx: Ctx, seen: Seen): void {
  if (pathLength(seen.line) < 0.3) return;
  hub(ctx, seen.at, isHollow(seen) ? HUB * 0.8 : HUB);
  arrows(ctx, seen, 0);
}

function hub(ctx: Ctx, [x, y]: Vec, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = AMBER;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 0.045;
  ctx.stroke();
  // A nut with a slot, so that it is seen to turn.
  ctx.beginPath();
  ctx.moveTo(x - r * 0.5, y);
  ctx.lineTo(x + r * 0.5, y);
  ctx.strokeStyle = DEEP;
  ctx.lineWidth = r * 0.42;
  ctx.stroke();
}

/** The hub of a loop, and three thin spokes to the line. They are pale and dotted: nothing bumps into them. */
function spokes(ctx: Ctx, { line, at }: Seen): void {
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU + TAU / 12;
    const far = reachAt(line, at, a);
    ctx.moveTo(at[0], at[1]);
    ctx.lineTo(at[0] + far * Math.cos(a), at[1] + far * Math.sin(a));
  }
  ctx.setLineDash([0.01, 0.11]);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 0.055;
  ctx.stroke();
  ctx.setLineDash([]);
  hub(ctx, at, HUB * 0.8);
  ctx.restore();
}

/** How far it is from a spot to the line that way, or nothing if it isn't there. */
function reachAt(line: Vec[], [x, y]: Vec, a: number): number {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const turned = (p: Vec): Vec => [(p[0] - x) * c + (p[1] - y) * s, (p[1] - y) * c - (p[0] - x) * s];
    const [p, q] = [turned(line[i - 1]), turned(line[i])];
    if (p[1] > 0 === q[1] > 0) continue;
    const u = p[0] + ((q[0] - p[0]) * p[1]) / (p[1] - q[1]);
    if (u > 0) best = Math.min(best, u);
  }
  return Number.isFinite(best) ? best : 0;
}

/** Which way it turns: an arrow from each end of a line, and one over the top of a loop. `turned` is how far its frame is turned on the board. */
function arrows(ctx: Ctx, seen: Seen, turned: number): void {
  const { line, at, way } = seen;
  const polar = (p: Vec): [number, number] => [Math.max(LEAST, dist(p, at)), Math.atan2(p[1] - at[1], p[0] - at[0])];
  const ends = [line[0], line[line.length - 1]];
  if (isHollow(seen) && dist(ends[0], ends[1]) < 0.25 * pathLength(line)) {
    const r = Math.max(...line.map((p) => dist(p, at))) + CLEAR;
    const half = Math.min(SWEEP, 1 / r) * 0.75;
    arrow(ctx, at, r, TAU / 4 - turned - way * half, way, 2 * half);
    return;
  }
  for (const p of ends) {
    const [r, a] = polar(p);
    // It starts a little way off the line.
    const gap = 0.2 / r;
    arrow(ctx, at, r, a + way * gap, way, Math.min(SWEEP, 1.1 / r + 0.1));
  }
}

/** An arrow round a spot, from that angle on. */
function arrow(ctx: Ctx, [x, y]: Vec, r: number, from: number, way: number, long: number): void {
  const to = from + way * long;
  const head = 0.17;
  const tip: Vec = [x + r * Math.cos(to), y + r * Math.sin(to)];
  // The way it goes there, leaning in a little, as the head is straight and the shaft is not.
  const lean = to + way * (TAU / 4 - head / (2 * r));
  const barb = (side: number): Vec => [tip[0] - head * Math.cos(lean + side), tip[1] - head * Math.sin(lean + side)];
  ctx.beginPath();
  ctx.arc(x, y, r, from, to, way < 0);
  ctx.moveTo(...barb(0.75));
  ctx.lineTo(...tip);
  ctx.lineTo(...barb(-0.75));
  for (const [color, width] of [[COLORS.goalHalo, 0.15], [edge, 0.1], [AMBER, 0.05]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}
