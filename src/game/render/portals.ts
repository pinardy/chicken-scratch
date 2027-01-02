import type { Game, Pose } from '../engine';
import type { DrawnShape, PieceInstance } from '../engine';
import { dist } from '../geometry';
import { reflect } from '../mirror';
import { LEAST, RING_TIME, acrossTo, type Portal } from '../portals';
import { STROKE_W } from '../stroke';
import type { Vec } from '../types';
import { COLORS, INK_LOOKS, TAU } from './theme';
import type { Overlay } from './theme';

/*
 * Portal ink: a violet slit in the air. Which two belong together is told by the knobs on their ends, which are alike in shape and
 * colour, and which way things come out by the arrow across each: in along the one is out along the other. One without a partner is
 * pale and broken, and its knobs are empty.
 */

type Ctx = CanvasRenderingContext2D;

const { edge, fill, shine } = INK_LOOKS.portal;
const GLOW = 'rgba(138, 85, 214, 0.28)';
/** What tells the pairs apart, besides the shape of their knobs: a round, a square, a pointed and a slanted one. */
const KNOBS = ['#ffb347', '#5fd3c0', '#ff8fb0', '#d8e35a'];
const KNOB = 0.15;
/** Half the length of an arrow across a line. */
const ARROW = 0.4;
/** Small teeth along the line point the same way, one every so many metres. */
const TEETH = 0.42;

/** On the backdrop, which is painted once: what never moves. */
export function paintPortalsStatic(_ctx: Ctx, _game: Game): void {}

/** Behind the pieces: which two belong together, for as long as there is time to look. */
export function paintPortalsBack(ctx: Ctx, game: Game, _overlay: Overlay, _pose: Pose): void {
  const { portals } = game;
  if (!portals || game.status !== 'ready') return;
  for (const line of portals.lines) {
    if (line.mate && portals.lines.indexOf(line) < portals.lines.indexOf(line.mate)) thread(ctx, middle(line.from, line.to), middle(line.mate.from, line.mate.to), KNOBS[line.sign]);
  }
}

/** In front of the pieces and of what has been drawn: the line in hand as it will land, and where things went through just now. */
export function paintPortals(ctx: Ctx, game: Game, overlay: Overlay, _pose: Pose): void {
  const { portals } = game;
  if (!portals) return;
  for (const { at, line, time, size, out } of portals.rings) {
    const t = (portals.time - time) / RING_TIME;
    if (t < 0 || t >= 1 || overlay.clock === 0) continue;
    // It runs along the line, and out of it on the side where the thing came out.
    const reach = (0.3 + 0.5 * size) * (out ? t : 1 - t) + 0.1;
    ctx.save();
    ctx.translate(at[0], at[1]);
    ctx.rotate(Math.atan2(line.along[1], line.along[0]));
    ctx.beginPath();
    ctx.ellipse(0, 0, reach, reach * 0.4, 0, 0, TAU);
    ctx.globalAlpha = 1 - t;
    ctx.strokeStyle = edge;
    ctx.lineWidth = 0.1;
    ctx.stroke();
    ctx.strokeStyle = KNOBS[line.sign];
    ctx.lineWidth = 0.05;
    ctx.stroke();
    ctx.restore();
  }
  if (!game.stroke || game.strokeInk !== 'portal' || (game.status !== 'ready' && game.status !== 'running')) return;
  const plan = portals.plan();
  if (!plan) return;
  const { from, to, mate, sign } = plan;
  // In a mirror a line and its reflection are a pair, with the arrow turned round as well.
  const [b, a] = game.mirror && !mate ? reflect([from, to]) : [];
  if (mate) thread(ctx, middle(from, to), middle(mate.from, mate.to), KNOBS[sign]);
  slit(ctx, from, to, sign, mate !== null || a !== undefined);
  if (a) slit(ctx, a, b, sign, true);
}

/** A line on the board. Painted with the ink, so that it is over the dark and the fog as all ink is. */
export function paintPortalLine(ctx: Ctx, game: Game, shape: DrawnShape, pose: Pose): void {
  const line = game.portals?.of(shape);
  if (!line) return;
  const p = game.pose(shape, pose);
  ctx.save();
  // Only in free play can it be somewhere else than where it was drawn: in the player's hand.
  ctx.translate(p.x - line.home[0], p.y - line.home[1]);
  slit(ctx, line.from, line.to, line.sign, line.mate !== null);
  ctx.restore();
}

/**
 * A piece that is half in and half out: each half at its own line, and nothing of it beyond. False if it isn't on its way through
 * anything, and has to be painted as it always is.
 */
export function paintHalves(ctx: Ctx, game: Game, piece: PieceInstance, pose: Pose, paint: (pose: Pose) => void): boolean {
  const way = game.portals?.crossing(piece.body);
  if (!way) return false;
  const p = { ...game.pose(piece, pose) };
  for (const [line, side, at] of [[way.at, way.side, p], [way.other, -way.side, acrossTo(way, p)]] as const) {
    ctx.save();
    half(ctx, line, side);
    paint(at);
    ctx.restore();
  }
  return true;
}

/** Keeps all that is painted from here on to one side of a line. */
function half(ctx: Ctx, { from: [x, y], along: [ax, ay], arrow: [nx, ny] }: Portal, side: number): void {
  const far = 40;
  ctx.beginPath();
  ctx.moveTo(x - ax * far, y - ay * far);
  ctx.lineTo(x + ax * far, y + ay * far);
  ctx.lineTo(x + ax * far + nx * far * side, y + ay * far + ny * far * side);
  ctx.lineTo(x - ax * far + nx * far * side, y - ay * far + ny * far * side);
  ctx.closePath();
  ctx.clip();
}

/** For a hint: which way round a line is to be drawn, by the arrow that it will have. */
export function paintPortalHint(ctx: Ctx, points: Vec[]): void {
  const [from, to] = [points[0], points[points.length - 1]];
  if (dist(from, to) < LEAST) return;
  arrow(ctx, from, to, true);
  // A dot where to begin.
  ctx.beginPath();
  ctx.arc(from[0], from[1], 0.17, 0, TAU);
  ctx.fillStyle = COLORS.mark;
  ctx.fill();
  ctx.strokeStyle = COLORS.inkEdge;
  ctx.lineWidth = 0.05;
  ctx.stroke();
}

const middle = (a: Vec, b: Vec): Vec => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/** Dots from the one of a pair to the other. */
function thread(ctx: Ctx, a: Vec, b: Vec, color: string): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.setLineDash([0, 0.3]);
  for (const [c, w] of [[edge, 0.11], [color, 0.065]] as const) {
    ctx.globalAlpha = 0.75;
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.stroke();
  }
  ctx.restore();
}

function slit(ctx: Ctx, from: Vec, to: Vec, sign: number, joined: boolean): void {
  const long = dist(from, to);
  if (long < 1e-3) return;
  ctx.save();
  ctx.lineCap = 'round';
  const line = (color: string, width: number) => {
    ctx.beginPath();
    ctx.moveTo(...from);
    ctx.lineTo(...to);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  if (joined) {
    line(GLOW, STROKE_W * 2.6);
    line(edge, STROKE_W);
    line(fill, STROKE_W * 0.6);
    if (shine) {
      ctx.setLineDash(shine.dash);
      line(shine.color, shine.width);
      ctx.setLineDash([]);
    }
    teeth(ctx, from, to, long);
  } else {
    ctx.setLineDash([0.16, 0.22]);
    line(edge, STROKE_W);
    line(fill, STROKE_W * 0.55);
    ctx.setLineDash([]);
  }
  arrow(ctx, from, to, joined);
  knob(ctx, from, sign, joined);
  knob(ctx, to, sign, joined);
  ctx.restore();
}

/** Small ones on the side that the arrow points to. */
function teeth(ctx: Ctx, from: Vec, to: Vec, long: number): void {
  const n = Math.floor((long / 2 - 0.35) / TEETH);
  ctx.save();
  frame(ctx, from, to);
  ctx.beginPath();
  for (let i = 1; i <= n; i++) {
    for (const x of [-i * TEETH, i * TEETH]) {
      ctx.moveTo(x - 0.08, -STROKE_W / 2);
      ctx.lineTo(x, -STROKE_W / 2 - 0.12);
      ctx.lineTo(x + 0.08, -STROKE_W / 2);
    }
  }
  ctx.fillStyle = edge;
  ctx.fill();
  ctx.restore();
}

/** From here on the middle of the line is the origin, and its arrow points down. */
function frame(ctx: Ctx, from: Vec, to: Vec): void {
  ctx.translate(...middle(from, to));
  ctx.rotate(Math.atan2(to[1] - from[1], to[0] - from[0]));
}

function arrow(ctx: Ctx, from: Vec, to: Vec, joined: boolean): void {
  ctx.save();
  frame(ctx, from, to);
  ctx.lineCap = ctx.lineJoin = 'round';
  const shape = () => {
    ctx.beginPath();
    ctx.moveTo(0, ARROW * 0.8);
    ctx.lineTo(0, -ARROW * 0.5);
    ctx.moveTo(-0.17, -ARROW * 0.5);
    ctx.lineTo(0, -ARROW);
    ctx.lineTo(0.17, -ARROW * 0.5);
    ctx.closePath();
  };
  shape();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 0.18;
  ctx.stroke();
  shape();
  ctx.strokeStyle = ctx.fillStyle = joined ? COLORS.ink : '#c9b3ee';
  ctx.lineWidth = 0.08;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function knob(ctx: Ctx, [x, y]: Vec, sign: number, joined: boolean): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  if (sign === 0) ctx.arc(0, 0, KNOB, 0, TAU);
  else if (sign === 1) ctx.rect(-KNOB * 0.9, -KNOB * 0.9, KNOB * 1.8, KNOB * 1.8);
  else {
    // Three corners, or four of which one points up.
    const n = sign === 2 ? 3 : 4;
    for (let i = 0; i < n; i++) ctx.lineTo(KNOB * 1.25 * Math.sin((i / n) * TAU), KNOB * 1.25 * Math.cos((i / n) * TAU));
    ctx.closePath();
  }
  ctx.lineJoin = 'round';
  ctx.fillStyle = joined ? KNOBS[sign] : '#efe6ff';
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 0.055;
  ctx.stroke();
  ctx.restore();
}
