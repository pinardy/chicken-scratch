import { SWINGS, bellParts, signOf, type Bell, type Sign } from '../bells';
import type { Game } from '../engine';
import type { PieceDef, Vec } from '../types';
import { COLORS, SH, TAU, trace } from './theme';

/**
 * Bells, painted on exactly what things bump into (bells.ts). Each note has a colour and a sign of its own, and the sign is what tells them
 * apart: the same ones are on the strip with the tune (components/Tune.tsx). A ring can be seen as well as heard.
 */
const B = {
  brass: '#f0c24f',
  brassDark: '#a87c16',
  edge: '#2b1a12',
  sign: '#fffaf0',
  shine: 'rgba(255, 255, 255, 0.42)',
  wrong: '#e0432c',
};
/** From the lowest note to the highest. */
export const NOTE_COLORS = ['#b93a2d', '#d96f22', '#c99312', '#4c8f3a', '#cf4f7f', '#2b84ac', '#5b55a6', '#1f7f72'] as const;
export const colorOf = (note: number): string => NOTE_COLORS[Math.min(8, Math.max(1, note)) - 1];

type Ctx = CanvasRenderingContext2D;

/** How far it swings (radians) after the hardest knock, and how often to and fro in a second. */
const SWAY = 0.24;
const PACE = 2.6;
/** How long the waves of a ring can be seen (s). */
const WAVES = 1.1;

// ------------------------------------------------------------------- signs

const around = (n: number, at: (a: number, i: number) => Vec): Vec[] => Array.from({ length: n }, (_, i) => at(TAU / 4 + (i / n) * TAU, i));
const round = (r: number, x = 0, y = 0) => around(24, (a) => [x + r * Math.cos(a), y + r * Math.sin(a)]);

/** Each fills a circle with a radius of 1 about as much as the others do. Up is up. */
const OUTLINES: Record<Sign, Vec[]> = {
  circle: round(0.82),
  triangle: [[0, 0.95], [0.98, -0.75], [-0.98, -0.75]],
  square: [[-0.76, 0.76], [0.76, 0.76], [0.76, -0.76], [-0.76, -0.76]],
  star: around(10, (a, i) => [(i % 2 ? 0.46 : 1.06) * Math.cos(a), (i % 2 ? 0.46 : 1.06) * Math.sin(a) - 0.06]),
  heart: around(28, (a) => {
    const t = a - TAU / 4;
    return [(16 * Math.sin(t) ** 3) / 17, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16 + 0.1];
  }),
  diamond: [[0, 1.1], [0.72, 0], [0, -1.1], [-0.72, 0]],
  // The outer edge from horn to horn, and back along the inner one.
  moon: [
    ...Array.from({ length: 19 }, (_, i): Vec => [0.2 + 0.98 * Math.cos(1.05 + (i / 18) * (TAU - 2.1)), 0.98 * Math.sin(1.05 + (i / 18) * (TAU - 2.1))]),
    ...Array.from({ length: 11 }, (_, i): Vec => [0.62 + 0.853 * Math.cos(TAU - 1.6 - (i / 10) * (TAU - 3.2)), 0.853 * Math.sin(TAU - 1.6 - (i / 10) * (TAU - 3.2))]),
  ],
  cross: [[-0.33, 0.95], [0.33, 0.95], [0.33, 0.33], [0.95, 0.33], [0.95, -0.33], [0.33, -0.33], [0.33, -0.95], [-0.33, -0.95], [-0.33, -0.33], [-0.95, -0.33], [-0.95, 0.33], [-0.33, 0.33]],
};
export const signOutline = (note: number): Vec[] => OUTLINES[signOf(note)];

/** The sign of a note, this big from the middle out. */
function signPath(ctx: Ctx, note: number, r: number): void {
  ctx.beginPath();
  trace(ctx, signOutline(note).map(([x, y]): Vec => [x * r, y * r]));
}

// ------------------------------------------------------------------- bells

/** Everything but the clapper, in one line. */
function shell(def: PieceDef): Vec[] {
  const { dome, skirt, lip } = bellParts(def);
  // Up the right side, over the top and down the left.
  return [lip[0], lip[1], lip[2], skirt[1], ...dome.slice(1), dome[0], skirt[0], lip[5]];
}

/** The outline of a bell in its own frame. */
export function bellPath(ctx: Ctx, def: PieceDef): void {
  ctx.beginPath();
  trace(ctx, bellParts(def).clapper);
  trace(ctx, shell(def));
}

const sizeOf = ({ shape }: PieceDef) => (shape.kind === 'box' ? shape : { w: 1, h: 1 });

/** How far it is over to one side. */
const swayOf = ({ since, hard, way }: Bell) => (since < SWINGS ? way * SWAY * (0.35 + 0.65 * hard) * Math.sin(since * PACE * TAU) * (1 - since / SWINGS) ** 1.5 : 0);

/** `still` is for people who prefer less motion. */
export function paintBells(ctx: Ctx, game: Game, still: boolean): void {
  for (const bell of game.bells?.bells ?? []) {
    const { def, body } = bell;
    const { x, y } = body.getPosition();
    const { h } = sizeOf(def);
    const sway = still ? 0 : swayOf(bell);
    for (const shadow of [true, false]) {
      ctx.save();
      if (shadow) ctx.translate(SH[0], SH[1]);
      ctx.translate(x, y);
      ctx.rotate(body.getAngle());
      // It hangs by its crown.
      ctx.translate(0, h / 2);
      ctx.rotate(sway);
      ctx.translate(0, -h / 2);
      if (shadow) {
        bellPath(ctx, def);
        ctx.fillStyle = COLORS.shadow;
        ctx.fill();
      } else paintBell(ctx, bell, sway, body.getAngle(), !game.bells!.tune.length && game.bells!.hasRung(body));
      ctx.restore();
    }
  }
}

function paintBell(ctx: Ctx, { def, note }: Bell, sway: number, angle: number, done: boolean): void {
  const { w, h } = sizeOf(def);
  const { clapper, lip } = bellParts(def);
  ctx.lineJoin = 'round';
  ctx.save();
  // The clapper is slower than the bell.
  ctx.translate(-0.9 * sway * w, 0);
  ctx.beginPath();
  trace(ctx, clapper);
  ctx.fillStyle = B.brassDark;
  ctx.fill();
  ctx.strokeStyle = B.edge;
  ctx.lineWidth = 0.04;
  ctx.stroke();
  ctx.restore();

  ctx.beginPath();
  trace(ctx, shell(def));
  ctx.fillStyle = colorOf(note);
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Brass where it is struck, and where it hangs.
  ctx.fillStyle = B.brass;
  ctx.fillRect(-w / 2, lip[0][1], w, 0.11 * h);
  ctx.beginPath();
  ctx.arc(0, h / 2, 0.15 * w, 0, TAU);
  ctx.fill();
  ctx.fillStyle = B.edge;
  ctx.fillRect(-w / 2, lip[0][1] + 0.1 * h, w, 0.03);
  ctx.beginPath();
  ctx.arc(-0.02 * w, 0.02 * h, 0.27 * w, 0.62 * Math.PI, 0.95 * Math.PI);
  ctx.strokeStyle = B.shine;
  ctx.lineWidth = 0.05 * w;
  ctx.stroke();
  ctx.restore();
  ctx.beginPath();
  trace(ctx, shell(def));
  ctx.strokeStyle = B.edge;
  ctx.lineWidth = 0.05;
  ctx.stroke();

  ctx.save();
  ctx.translate(0, 0.02 * h);
  // Whichever way the bell is turned, the sign is the right way up.
  ctx.rotate(-angle);
  paintSign(ctx, note, 0.215 * Math.min(w, h));
  ctx.restore();
  if (done) paintTick(ctx, 0.34 * w, -0.36 * h, 0.15 * Math.min(w, h));
}

function paintSign(ctx: Ctx, note: number, r: number): void {
  signPath(ctx, note, r);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = B.edge;
  ctx.lineWidth = 0.4 * r;
  ctx.stroke();
  ctx.fillStyle = ctx.strokeStyle = B.sign;
  ctx.lineWidth = 0.08 * r;
  ctx.fill();
  ctx.stroke();
}

/** It has rung, and that was all it had to do. */
function paintTick(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = B.brass;
  ctx.fill();
  ctx.strokeStyle = B.edge;
  ctx.lineWidth = 0.03;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 0.5 * r, y);
  ctx.lineTo(x - 0.1 * r, y - 0.42 * r);
  ctx.lineTo(x + 0.55 * r, y + 0.42 * r);
  ctx.lineWidth = 0.3 * r;
  ctx.stroke();
}

/** At night a bell can be told by its sign as well. */
export function paintNightSign(ctx: Ctx, def: PieceDef, angle: number): void {
  const { w, h } = sizeOf(def);
  ctx.save();
  ctx.translate(0, 0.02 * h);
  ctx.rotate(-angle);
  signPath(ctx, def.bell!, 0.215 * Math.min(w, h));
  ctx.fillStyle = 'rgba(255, 250, 240, 0.8)';
  ctx.fill();
  ctx.restore();
}

/** Over everything that is in play: which bell comes next in the tune, and what a ring looks like. */
export function paintRings(ctx: Ctx, game: Game, still: boolean): void {
  const all = game.bells;
  if (!all) return;
  for (const bell of all.bells) {
    const { def, body, since, note } = bell;
    // Not on the sheet with the pictures of all pieces.
    if (!def.fixed) continue;
    const { x, y } = body.getPosition();
    const { w, h } = sizeOf(def);
    const r = Math.max(w, h) / 2;
    if (since < WAVES) paintWaves(ctx, bell, [x, y], r, still);
    else if (all.next === note && (game.status === 'ready' || game.status === 'running')) paintPointer(ctx, x, y + r + 0.12);
  }
}

/** Two bows on either side. For a wrong note they are broken, and there is a cross over the bell; for the others there is a note. */
function paintWaves(ctx: Ctx, { since, verdict, hard }: Bell, [x, y]: Vec, r: number, still: boolean): void {
  const t = still ? 0.45 : since / WAVES;
  const wrong = verdict === 'wrong';
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = Math.min(1, 2.2 * (1 - since / WAVES));
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const k of [0, 1]) {
    const far = r * (1.08 + 0.3 * k + (0.35 + 0.25 * hard) * t);
    for (const side of [0, Math.PI]) {
      const wide = 0.62 - 0.1 * k;
      ctx.moveTo(far * Math.cos(side - wide), far * Math.sin(side - wide));
      ctx.arc(0, 0, far, side - wide, side + wide);
    }
  }
  if (wrong) ctx.setLineDash([0.02, 0.17]);
  ctx.strokeStyle = B.edge;
  ctx.lineWidth = 0.13;
  ctx.stroke();
  ctx.strokeStyle = wrong ? B.wrong : verdict === 'right' ? B.brass : B.sign;
  ctx.lineWidth = 0.07;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.translate(0, r + 0.3 + (still || wrong ? 0.1 : 0.35 * t));
  ctx.beginPath();
  if (wrong) {
    for (const s of [-1, 1]) {
      ctx.moveTo(-0.14 * s, -0.14);
      ctx.lineTo(0.14 * s, 0.14);
    }
  } else {
    // An eighth note, all in one stroke with a head to it.
    ctx.moveTo(0.05, -0.12);
    ctx.lineTo(0.05, 0.2);
    ctx.quadraticCurveTo(0.09, 0.09, 0.2, 0.05);
    ctx.moveTo(-0.01, -0.14);
    ctx.lineTo(-0.03, -0.14);
  }
  for (const [color, wide] of [[B.edge, 0.17], [wrong ? B.wrong : B.sign, 0.09]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = wide;
    ctx.stroke();
  }
  if (!wrong) {
    ctx.beginPath();
    ctx.ellipse(-0.03, -0.13, 0.095, 0.075, 0.3, 0, TAU);
    ctx.fillStyle = B.sign;
    ctx.fill();
  }
  ctx.restore();
}

/** This one next. */
function paintPointer(ctx: Ctx, x: number, y: number): void {
  ctx.beginPath();
  trace(ctx, [[x, y], [x + 0.19, y + 0.25], [x - 0.19, y + 0.25]]);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = B.edge;
  ctx.lineWidth = 0.1;
  ctx.stroke();
  ctx.fillStyle = B.brass;
  ctx.fill();
}
