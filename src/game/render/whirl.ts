import { SIMPLIFY_EPS, type Game, type Pose } from '../engine';
import { simplify } from '../geometry';
import { weightOf } from '../scales';
import { BREATH, isRover, tooHeavy, type Whirl } from '../whirl';
import { BOARD_W, type Vec } from '../types';
import { P, TAU, trace } from './theme';

/**
 * Whirlwinds: ribbons of paper that go round and round, inside of a pale column that is exactly as far as it reaches. What it carries is between the ribbons at
 * the back and those at the front. The sign on top says how much line it can pick up, and points the way that it is going. On the backdrop is its way: a dotted
 * line along its foot, and at each end an arrow down from where it lets go. While a line is being drawn, a second sign says what that weighs, and what the
 * whirlwind will do about it.
 */
const W = {
  air: 'rgba(233, 241, 250, 0.34)',
  airNight: 'rgba(190, 214, 245, 0.12)',
  side: 'rgba(78, 101, 133, 0.6)',
  ribbon: ['#c9d8ea', '#e6eef7', '#b3c6de'],
  back: '#93a9c6',
  edge: '#4e6585',
  straw: '#f0c24f',
  leaf: '#6fae4e',
  dust: '#d9c3a0',
  plan: '#4e6585',
  planHalo: 'rgba(255, 255, 255, 0.85)',
  planNight: 'rgba(207, 230, 255, 0.6)',
  heavy: '#f6c1b4',
};
type Ctx = CanvasRenderingContext2D;

/** Between two ribbons (m), and how flat they are. */
const GAP = 0.62;
const FLAT = 0.2;
/** How fast it spins (radians a second of the player's own time). */
const SPIN = 5;
const TEXT = 0.38;
/** Into how many pieces a ribbon is cut to draw it, and how much lower it ends than it begins (m). */
const STRIPS = 18;
const SINK = 0.3;

/** Where it is on the screen right now. */
function placeOf(game: Game, w: Whirl, pose: Pose): Vec {
  const p = game.pose(game.pieces.find((q) => q.body === w.body)!, pose);
  return [p.x, p.y];
}

/** All its ribbons, from the foot up: how high, how wide to each side, and how far off the middle. */
function ribbons(w: Whirl, x: number, clock: number): Array<{ y: number; x: number; rx: number; i: number }> {
  const high = w.high - w.low;
  const n = Math.max(2, Math.round((high - 0.3) / GAP));
  // It sags while it takes a breath.
  const sag = w.breath ? 1 - 0.25 * Math.sin((Math.PI * w.breath) / BREATH) : 1;
  return Array.from({ length: n }, (_, i) => {
    const up = (i + 0.5) / n;
    const rx = w.half * (0.5 + 0.42 * up + 0.06 * Math.sin(i * 2.4 + clock * 2)) * sag;
    return { i, rx, y: w.low + 0.2 + up * (high - 0.3), x: x + (w.half - rx) * 0.8 * Math.sin(clock * 3.1 - i * 0.9) };
  });
}

// ------------------------------------------------------------------ the plan

/** On the backdrop: its way, and where things come down. */
export function paintWhirlWays(ctx: Ctx, game: Game, night = false): void {
  for (const w of game.whirls?.whirls ?? []) {
    if (!isRover(w.def)) continue;
    const foot = w.low + 0.14;
    const inks = night ? [[0, W.planNight] as const] : ([[0.045, W.planHalo], [0, W.plan]] as const);
    for (const [grow, color] of inks) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.055 + 2 * grow;
      ctx.beginPath();
      // From one end to the other, and an arrowhead at both.
      ctx.setLineDash([0.001, 0.24]);
      ctx.moveTo(w.from, foot);
      ctx.lineTo(w.to, foot);
      ctx.stroke();
      ctx.setLineDash([]);
      for (const [x, side] of [[w.from, 1], [w.to, -1]] as const) {
        // The place where it turns: all that was in the air comes straight down.
        ctx.beginPath();
        ctx.setLineDash([0.14, 0.17]);
        ctx.moveTo(x, w.high - 0.1);
        ctx.lineTo(x, foot + 0.3);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(x - 0.17, foot + 0.42);
        ctx.lineTo(x, foot + 0.22);
        ctx.lineTo(x + 0.17, foot + 0.42);
        ctx.moveTo(x + side * 0.2, foot + 0.14);
        ctx.lineTo(x, foot);
        ctx.lineTo(x + side * 0.2, foot - 0.12);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x - 0.24, w.high);
        ctx.lineTo(x + 0.24, w.high);
        ctx.stroke();
      }
    }
  }
}

// -------------------------------------------------------------- the whirlwind

/** Behind whatever is in it. `clock` stands still for people who prefer less motion. */
export function paintWhirlBacks(ctx: Ctx, game: Game, clock: number, pose: Pose): void {
  for (const w of game.whirls?.whirls ?? []) {
    const [x] = placeOf(game, w, pose);
    ctx.fillStyle = game.level.dark ? W.airNight : W.air;
    ctx.beginPath();
    ctx.roundRect(x - w.half, w.low, 2 * w.half, w.high - w.low, Math.min(0.3, w.half / 2));
    ctx.fill();
    ctx.strokeStyle = W.side;
    ctx.lineWidth = 0.035;
    ctx.setLineDash([0.02, 0.15]);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const r of ribbons(w, x, clock * SPIN * 0.2)) {
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.rx, FLAT * r.rx, 0, 0.12, Math.PI - 0.12);
      ctx.strokeStyle = W.back;
      ctx.lineWidth = 0.06;
      ctx.stroke();
    }
    specks(ctx, w, x, clock, false);
  }
}

/** In front of whatever is in it. */
export function paintWhirlFronts(ctx: Ctx, game: Game, clock: number, pose: Pose): void {
  for (const w of game.whirls?.whirls ?? []) {
    const [x] = placeOf(game, w, pose);
    ctx.save();
    ctx.globalAlpha = w.breath ? 0.65 : 0.92;
    for (const [px, py, r] of [[-0.55, 0.12, 0.13], [0.5, 0.11, 0.15], [-0.1, 0.08, 0.11]]) {
      ctx.beginPath();
      ctx.ellipse(x + px * w.half + 0.05 * Math.sin(clock * 6 + px * 9), w.low + py, 1.5 * r, r, 0, 0, TAU);
      ctx.fillStyle = W.dust;
      ctx.fill();
    }
    for (const r of ribbons(w, x, clock * SPIN * 0.2)) {
      ribbon(ctx, r, 0.7 + 0.22 * Math.sin(clock * SPIN + r.i * 1.7));
      ctx.fillStyle = W.ribbon[r.i % W.ribbon.length];
      ctx.fill();
      ctx.strokeStyle = W.edge;
      ctx.lineWidth = 0.035;
      ctx.stroke();
    }
    specks(ctx, w, x, clock, true);
    ctx.restore();
  }
}

/** A strip that comes round from the right, sinks towards the left and curls away to the back there. It is widest `along` the way, and pointed at both ends. */
function ribbon(ctx: Ctx, r: { x: number; y: number; rx: number }, along: number): void {
  const thick = Math.min(0.3, 0.36 * r.rx);
  const [upper, lower]: [Vec[], Vec[]] = [[], []];
  for (let k = 0; k <= STRIPS; k++) {
    const t = k / STRIPS;
    const a = 0.25 - t * (Math.PI + 0.75);
    const wide = (thick / 2) * Math.sin(Math.PI * t ** (Math.log(0.5) / Math.log(along)));
    const [px, py] = [r.x + r.rx * Math.cos(a), r.y + 1.5 * FLAT * r.rx * Math.sin(a) + SINK * (0.5 - t)];
    upper.push([px, py + wide]);
    lower.unshift([px, py - wide]);
  }
  ctx.beginPath();
  trace(ctx, [...upper, ...lower]);
}

/** Straws and leaves that go round with it, on this side or on the far one. */
function specks(ctx: Ctx, w: Whirl, x: number, clock: number, front: boolean): void {
  const n = Math.max(3, Math.round((w.high - w.low) * 1.2));
  for (let i = 0; i < n; i++) {
    const a = clock * SPIN * (0.8 + 0.07 * (i % 4)) + i * 2.4;
    if (Math.sin(a) < 0 !== front) continue;
    const up = (i + 0.5) / n;
    const rx = w.half * (0.55 + 0.35 * up);
    ctx.save();
    ctx.translate(x + rx * Math.cos(a), w.low + 0.25 + up * (w.high - w.low - 0.5) + FLAT * rx * Math.sin(a));
    ctx.rotate(a * 1.7 + i);
    ctx.beginPath();
    if (i % 3 === 1) ctx.ellipse(0, 0, 0.11, 0.05, 0, 0, TAU);
    else ctx.roundRect(-0.11, -0.025, 0.22, 0.05, 0.02);
    ctx.fillStyle = i % 3 === 1 ? W.leaf : W.straw;
    ctx.strokeStyle = P.eye;
    ctx.lineWidth = 0.045;
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }
}

// ----------------------------------------------------------------- the signs

export function paintWhirlSigns(ctx: Ctx, game: Game, pose: Pose): void {
  const { stroke } = game;
  const pen = stroke && game.whirls ? weightOf(simplify(stroke, SIMPLIFY_EPS), game.strokeInk, game.strokePen) : null;
  for (const w of game.whirls?.whirls ?? []) {
    // Not on the sheet with the pictures of all pieces.
    if (!w.def.fixed) continue;
    const [x] = placeOf(game, w, pose);
    const y = Math.min(w.high + 0.3, game.height - 0.3);
    sign(ctx, [x, y], `${Number(w.def.whirl!.lifts.toFixed(1))} m`, 'line', isRover(w.def) ? w.dir : 0);
    if (pen === null) continue;
    const heavy = tooHeavy(w.def, pen);
    sign(ctx, [x, y + 0.6 > game.height - 0.3 ? y - 0.6 : y + 0.6], `${Math.max(0, pen).toFixed(1)} m`, heavy ? 'turn' : 'up', 0, heavy ? W.heavy : P.cream);
  }
}

/** A board with a picture and a number on it. With `points`, one end of it is an arrow. */
function sign(ctx: Ctx, [x, y]: Vec, text: string, icon: 'line' | 'up' | 'turn', points: 1 | -1 | 0, fill: string = P.cream): void {
  ctx.save();
  ctx.font = "700 1px 'Fredoka Variable', system-ui, sans-serif";
  const half = (ctx.measureText(text).width * TEXT + 0.66) / 2;
  const tip = points ? 0.24 : 0;
  ctx.translate(Math.min(BOARD_W - half - tip - 0.04, Math.max(half + tip + 0.04, x)), y);
  ctx.save();
  if (points === -1) ctx.scale(-1, 1);
  ctx.beginPath();
  ctx.moveTo(-half, 0.24);
  ctx.lineTo(half, 0.24);
  if (points) ctx.lineTo(half + tip, 0);
  ctx.lineTo(half, -0.24);
  ctx.lineTo(-half, -0.24);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = 0.09;
  ctx.stroke();
  ctx.fill();
  ctx.restore();

  ctx.translate(-half + 0.26, 0);
  ctx.beginPath();
  if (icon === 'line') {
    ctx.moveTo(-0.14, -0.08);
    ctx.bezierCurveTo(-0.04, 0.22, 0.02, -0.22, 0.14, 0.08);
  } else if (icon === 'up') {
    ctx.moveTo(0, -0.13);
    ctx.lineTo(0, 0.13);
    ctx.moveTo(-0.1, 0.03);
    ctx.lineTo(0, 0.14);
    ctx.lineTo(0.1, 0.03);
  } else {
    // There and back.
    ctx.moveTo(-0.12, 0.09);
    ctx.lineTo(0.04, 0.09);
    ctx.arc(0.04, 0, 0.09, Math.PI / 2, -Math.PI / 2, true);
    ctx.lineTo(-0.12, -0.09);
    ctx.moveTo(-0.04, -0.01);
    ctx.lineTo(-0.13, -0.09);
    ctx.lineTo(-0.04, -0.17);
  }
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = icon === 'line' ? 0.11 : 0.065;
  ctx.stroke();
  if (icon === 'line') {
    ctx.strokeStyle = '#fffaf0';
    ctx.lineWidth = 0.05;
    ctx.stroke();
  }
  // Text is the one thing that must not be drawn y-up.
  ctx.scale(TEXT, -TEXT);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = P.eye;
  ctx.fillText(text, 0.24 / TEXT, 0.05);
  ctx.restore();
}
