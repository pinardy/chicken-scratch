import type { Game, Pose } from '../engine';
import { LASTS, REACH, WIDTH, strengthAt, turnOfSwipe, type Puff } from '../gusts';
import type { Vec } from '../types';
import type { Wind } from '../yard';
import { COLORS, P, TAU, strokeMark, type Overlay } from './theme';
import { trace } from './whistle';

/*
 * The wind that the player blows: curls of air and a few leaves that rush down the lane, and stop where the wind does. A fan's stream is a pale
 * band with streaks (yard.ts), so the two can be told apart. While the finger is down the lane is there as a dashed box with arrows in it, and
 * whatever it would catch has a bright rim.
 */
type Ctx = CanvasRenderingContext2D;

const G = {
  edge: '#3f7596',
  band: 'rgba(255, 255, 255, 0.34)',
  plan: 'rgba(255, 255, 255, 0.3)',
  leaves: ['#7cc04f', P.straw, '#d8742c'],
};
/** How fast the curls go (m/s), and how long they are (m). */
const SPEED = 9;
const LONG = 1.5;
/** One curl in each of these rows: how far across (-0.5 to 0.5), when it sets out (s), and how big its crook is, with the side it turns to. */
const CURLS: Array<[across: number, at: number, crook: number]> = [
  [0.3, 0, 0.17],
  [-0.08, 0.1, -0.2],
  [-0.34, 0.03, -0.14],
  [0.12, 0.27, 0.19],
  [-0.24, 0.36, -0.17],
  [0.36, 0.44, 0.14],
  [0, 0.52, 0.2],
];
const LEAVES: Array<[across: number, at: number, spin: number]> = [
  [0.18, 0.04, 9],
  [-0.3, 0.2, -12],
  [0.02, 0.4, 10],
];

/** On the backdrop, which is painted once: what never moves. */
export function paintGustsStatic(_ctx: Ctx, _game: Game): void {}

/** Behind the pieces: while the player aims, the lane and a rim round what is in it. */
export function paintGustsBack(ctx: Ctx, { gusts }: Game, _overlay: Overlay, _pose: Pose): void {
  const lane = gusts?.aim && gusts.lane(gusts.aim.at, gusts.aim.to);
  if (!lane) return;
  inLane(ctx, lane.wind, () => {
    outline(ctx, lane.wind, lane.open);
    ctx.fillStyle = G.plan;
    ctx.fill();
  });
  ctx.save();
  ctx.beginPath();
  for (const body of lane.met) if (body.isActive()) trace(ctx, body);
  ctx.strokeStyle = COLORS.inkEdge;
  ctx.lineWidth = 0.36;
  ctx.stroke();
  ctx.strokeStyle = COLORS.mark;
  ctx.lineWidth = 0.26;
  ctx.stroke();
  ctx.restore();
}

/** In front of the pieces and of what has been drawn. */
export function paintGusts(ctx: Ctx, { gusts }: Game, overlay: Overlay, _pose: Pose): void {
  if (!gusts) return;
  for (const puff of gusts.puffs) inLane(ctx, puff.wind, () => (overlay.clock === 0 ? paintStill(ctx, puff) : paintPuff(ctx, puff)));
  const lane = gusts.aim && gusts.lane(gusts.aim.at, gusts.aim.to);
  if (!lane) return;
  const { wind, open } = lane;
  inLane(ctx, wind, () => {
    outline(ctx, wind, open);
    ctx.setLineDash([0.18, 0.16]);
    ctx.lineCap = 'butt';
    lines(ctx, 0.05);
    ctx.setLineDash([]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    const [from, to] = spanOf(wind, open, 0);
    for (let x = from + 0.5; x < to - 0.25; x += 1.05) {
      ctx.moveTo(x - 0.2, 0.28);
      ctx.lineTo(x + 0.1, 0);
      ctx.lineTo(x - 0.2, -0.28);
    }
    lines(ctx, 0.1);
  });
}

/** Work in a frame with the middle of where the wind comes from at 0, blowing along +x. */
function inLane(ctx: Ctx, { from, dir }: Wind, paint: () => void): void {
  const n = from.length - 1;
  ctx.save();
  ctx.translate((from[0][0] + from[n][0]) / 2, (from[0][1] + from[n][1]) / 2);
  ctx.rotate(Math.atan2(dir[1], dir[0]));
  ctx.lineCap = ctx.lineJoin = 'round';
  paint();
  ctx.restore();
}

/** From where to where the wind blows, so far across (-0.5 to 0.5). */
function spanOf({ start }: Wind, open: number[], across: number): [number, number] {
  const ray = Math.min(open.length - 1, Math.max(0, Math.floor((across + 0.5) * open.length)));
  return [start![ray], open[ray]];
}

/** Round all of it, with a step wherever something cuts it short. */
function outline(ctx: Ctx, { start, reach }: Wind, open: number[]): void {
  const n = open.length;
  const y = (i: number) => (i / n - 0.5) * WIDTH;
  ctx.beginPath();
  for (let a = 0; a < n; a++) {
    if (start![a] >= reach) continue;
    let b = a;
    while (b + 1 < n && start![b + 1] < reach) b++;
    ctx.moveTo(start![a], y(a));
    for (let i = a; i <= b; i++) {
      ctx.lineTo(open[i], y(i));
      ctx.lineTo(open[i], y(i + 1));
    }
    for (let i = b; i >= a; i--) {
      ctx.lineTo(start![i], y(i + 1));
      ctx.lineTo(start![i], y(i));
    }
    ctx.closePath();
    a = b;
  }
}

/** White with a blue edge, to be seen on sky and barn alike. */
function lines(ctx: Ctx, width: number): void {
  ctx.strokeStyle = G.edge;
  ctx.lineWidth = width + 0.06;
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = width;
  ctx.stroke();
}

/** A pale breath over the whole lane, as strong as the wind is. */
function paintBand(ctx: Ctx, { wind, age, open }: Puff): void {
  ctx.globalAlpha = strengthAt(age);
  outline(ctx, wind, open);
  const fade = ctx.createLinearGradient(0, 0, wind.reach, 0);
  fade.addColorStop(0, G.band);
  fade.addColorStop(0.7, G.band);
  fade.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = fade;
  ctx.fill();
}

function paintPuff(ctx: Ctx, puff: Puff): void {
  const { wind, age, open } = puff;
  paintBand(ctx, puff);
  for (const [across, at, crook] of CURLS) {
    const [from, to] = spanOf(wind, open, across);
    const head = from + SPEED * (age - at);
    if (head > from + 0.2) curl(ctx, Math.max(from, head - LONG), Math.min(to, head), across * WIDTH, head < to ? crook : 0, 1 - Math.max(0, head - to) / LONG - 0.5 * (Math.min(head, to) / wind.reach) ** 2);
  }
  LEAVES.forEach(([across, at, spin], i) => {
    const t = age - at;
    const [from, to] = spanOf(wind, open, across);
    const x = from + 0.75 * SPEED * t;
    if (t < 0 || x > to - 0.1) return;
    ctx.globalAlpha = Math.max(0, 1 - 0.6 * (x / wind.reach) ** 2);
    leaf(ctx, x, across * WIDTH + 0.12 * Math.sin(t * 14), t * spin, G.leaves[i]);
  });
  ctx.globalAlpha = 1;
}

/** For people who prefer less movement: the curls stand where they are, and only fade. */
function paintStill(ctx: Ctx, puff: Puff): void {
  paintBand(ctx, puff);
  const seen = Math.min(1, Math.max(0, (LASTS + 0.1 - puff.age) * 3));
  CURLS.slice(0, 5).forEach(([across, , crook], i) => {
    const [from, to] = spanOf(puff.wind, puff.open, across);
    const head = Math.min(to, from + 1.6 + 0.75 * ((i * 3) % 5));
    if (head > from + 0.2) curl(ctx, Math.max(from, head - LONG), head, across * WIDTH, head < to ? crook : 0, seen);
  });
  ctx.globalAlpha = 1;
}

/** A line of air from x0 to x1, with a crook at its head. */
function curl(ctx: Ctx, x0: number, x1: number, y: number, crook: number, alpha: number): void {
  if (x1 - x0 < 0.08 || alpha <= 0) return;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.lineTo(x1, y);
  if (crook) {
    const r = Math.abs(crook);
    const side = Math.sign(crook);
    ctx.arc(x1, y + crook, r, (-side * TAU) / 4, side * 0.55 * TAU, side < 0);
  }
  lines(ctx, 0.06);
}

function leaf(ctx: Ctx, x: number, y: number, turn: number, fill: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.beginPath();
  ctx.moveTo(-0.14, 0);
  ctx.quadraticCurveTo(0, 0.13, 0.16, 0);
  ctx.quadraticCurveTo(0, -0.13, -0.14, 0);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = COLORS.inkEdge;
  ctx.lineWidth = 0.035;
  ctx.stroke();
  ctx.restore();
}

/** In a hint: the lane, and in it a ring where the finger comes down and an arrow for the way to swipe. */
export function paintGustHint(ctx: Ctx, swipe: { at: Vec; to: Vec }): void {
  ctx.save();
  ctx.translate(...swipe.at);
  ctx.rotate(turnOfSwipe(swipe.at, swipe.to));
  ctx.beginPath();
  ctx.rect(-0.5, -WIDTH / 2, REACH + 0.5, WIDTH);
  ctx.fillStyle = G.plan;
  ctx.fill();
  ctx.setLineDash([0.16, 0.16]);
  lines(ctx, 0.04);
  ctx.setLineDash([]);
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.arc(0, 0, 0.26, 0, TAU);
  strokeMark(ctx, 0.08);
  ctx.beginPath();
  ctx.moveTo(0.42, 0);
  ctx.lineTo(1.9, 0);
  ctx.moveTo(1.55, 0.32);
  ctx.lineTo(1.9, 0);
  ctx.lineTo(1.55, -0.32);
  strokeMark(ctx, 0.1);
  ctx.restore();
}

/** In the picture to share: an arrow where the player swiped, with a crook at its tail. Only the path. */
export function gustTrace(ctx: Ctx, { at, to }: { at: Vec; to: Vec }): void {
  const a = turnOfSwipe(at, to);
  const [x, y] = [at[0] + 1.8 * Math.cos(a), at[1] + 1.8 * Math.sin(a)];
  ctx.moveTo(at[0], at[1]);
  ctx.lineTo(x, y);
  for (const side of [-2.6, 2.6]) {
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.35 * Math.cos(a + side), y + 0.35 * Math.sin(a + side));
  }
}
