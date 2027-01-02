import { SIMPLIFY_EPS, type Game } from '../engine';
import { DEG, simplify } from '../geometry';
import { BEAM_END, BEAM_H, DIAL_R as DIAL, DWELL, LEVEL, MOST_TILT, PAN_T, RIM_H, RIM_W, SENSE, weightOf, type Scale } from '../scales';
import { BOARD_W, type Vec } from '../types';
import { COLORS, P, SH, TAU, inkLook } from './theme';

/**
 * Scales: a brass beam on an iron post, with a brass pan hanging from either end. Beam, pans and post are solid. The strings are
 * behind everything, and so is the dial, which is painted on the wall behind the post: it has no shadow.
 *
 * The needle leans towards the heavier pan, three times as far as the beam does, so that the last bit can be read on a phone. Every
 * tick is half a metre of line too much. Between the two long ticks at the top the scales are level. The tags say what each pan holds,
 * in metres of plain line, and the one with the pencil what the line that is being drawn will weigh.
 */
const S = {
  brass: '#e9b949',
  brassLight: '#f8dd8c',
  brassDark: '#b98a1f',
  brassEdge: '#5f430c',
  iron: '#4d5a66',
  ironLight: '#6d7c8a',
  ironEdge: '#232b33',
  string: '#4a3a22',
  dial: '#fff6e3',
  dialEdge: '#96805a',
  level: '#cfe6b8',
  tick: '#2b1a12',
  needle: '#b5392c',
  done: '#2e7d32',
};

/** How much further than the beam the needle leans, and how long it is (m). */
const GAIN = 3;
const NEEDLE = 0.84;
/** The size of the writing on a tag (m). */
const TEXT = 0.34;

type Ctx = CanvasRenderingContext2D;

/** Where its beam and pans are in this frame: between the last two physics steps. */
function placeOf(game: Game, s: Scale): { tilt: number; ends: [Vec, Vec] } {
  const now = s.beam.getAngle();
  const tilt = s.prev + (now - s.prev) * game.alpha;
  const end = (side: number): Vec => [s.pivot[0] + side * s.arm * Math.cos(tilt), s.pivot[1] + side * s.arm * Math.sin(tilt)];
  return { tilt, ends: [end(-1), end(1)] };
}

/** Behind the pieces: whoever sits in a pan is in front of its strings. */
export function paintScales(ctx: Ctx, game: Game): void {
  const all = game.scales;
  if (!all) return;
  for (const s of all.scales) {
    const { tilt, ends } = placeOf(game, s);
    paintDial(ctx, s, tilt);
    paintStrings(ctx, s, ends);
    for (const pass of ['shadow', 'body'] as const) {
      ctx.save();
      if (pass === 'shadow') ctx.translate(SH[0], SH[1]);
      paintPost(ctx, s, pass);
      for (const end of ends) paintPan(ctx, s, end, pass);
      paintBeam(ctx, s, tilt, pass);
      ctx.restore();
    }
    paintNeedle(ctx, s, tilt);
  }
}

/** In the dark: the edge of beam and pans, like that of every other thing. The post is a piece and has its own. */
export function outlineScales(ctx: Ctx, game: Game, color: string): void {
  for (const s of game.scales?.scales ?? []) {
    const { tilt, ends } = placeOf(game, s);
    const long = s.arm + BEAM_END;
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.055;
    for (const end of ends) {
      trayPath(ctx, s, end);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(s.pivot[0], s.pivot[1]);
    ctx.rotate(tilt);
    ctx.strokeRect(-long, -BEAM_H / 2, 2 * long, BEAM_H);
    ctx.restore();
  }
}

/** In front of everything: what the pans hold, and what the line in hand will weigh. */
export function paintWeights(ctx: Ctx, game: Game): void {
  const all = game.scales;
  if (!all) return;
  for (const s of all.scales) {
    const { ends } = placeOf(game, s);
    s.pans.forEach((pan, i) => {
      const [x, y] = ends[i];
      tag(ctx, [x, y - s.drop - PAN_T - 0.3], amount(pan.load), 'plain');
    });
  }
  const { stroke } = game;
  if (!stroke) return;
  const pen = weightOf(simplify(stroke, SIMPLIFY_EPS), game.strokeInk, game.strokePen);
  for (const s of all.scales) {
    const [x, y] = s.pivot;
    const above = y + DIAL + 0.42;
    tag(ctx, [x, above > game.height - 0.3 ? y - 0.75 : above], amount(pen, true), 'pen', inkLook(game.strokeInk).fill);
  }
}

/** To one place. An empty pan says 0, and what a line adds has its sign. */
function amount(metres: number, signed = false): string {
  const tenths = Math.round(metres * 10);
  if (!tenths) return '0';
  return `${tenths < 0 ? '\u2212' : signed ? '+' : ''}${(Math.abs(tenths) / 10).toFixed(1)}`;
}

function tag(ctx: Ctx, [x, y]: Vec, text: string, kind: 'plain' | 'pen', ink: string = COLORS.ink): void {
  ctx.save();
  ctx.font = "700 1px 'Fredoka Variable', system-ui, sans-serif";
  const icon = kind === 'pen' ? 0.36 : 0;
  const wide = Math.max(0.62, ctx.measureText(text).width * TEXT + 0.3) + icon;
  ctx.translate(Math.min(BOARD_W - wide / 2 - 0.04, Math.max(wide / 2 + 0.04, x)), Math.max(0.26, y));
  ctx.beginPath();
  ctx.roundRect(-wide / 2, -0.22, wide, 0.44, 0.12);
  ctx.fillStyle = P.cream;
  ctx.fill();
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = 0.04;
  ctx.stroke();
  if (kind === 'pen') {
    // A squiggle in the ink that is being drawn with.
    const at = -wide / 2 + 0.11;
    ctx.beginPath();
    ctx.moveTo(at, -0.08);
    ctx.bezierCurveTo(at + 0.1, 0.22, at + 0.16, -0.22, at + 0.28, 0.08);
    for (const [color, width] of [[P.eye, 0.11], [ink, 0.055]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }
  // Text is the one thing that must not be drawn y-up.
  ctx.scale(TEXT, -TEXT);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = P.eye;
  ctx.fillText(text, icon / 2 / TEXT, 0.05);
  ctx.restore();
}

// ------------------------------------------------------------------- the dial

/** How far the needle leans when one pan has this many metres of line too much. */
const leanFor = (metres: number): number => GAIN * Math.atan(metres / SENSE);

function paintDial(ctx: Ctx, s: Scale, tilt: number): void {
  const [x, y] = s.pivot;
  const most = GAIN * MOST_TILT * DEG;
  const level = GAIN * LEVEL * DEG;
  ctx.save();
  ctx.translate(x, y);
  const fan = (r: number, half: number) => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, Math.PI / 2 - half, Math.PI / 2 + half);
    ctx.closePath();
  };
  fan(DIAL, most + 0.14);
  ctx.fillStyle = S.dial;
  ctx.fill();
  ctx.strokeStyle = S.dialEdge;
  ctx.lineWidth = 0.045;
  ctx.stroke();
  // Where the needle has to be.
  fan(DIAL - 0.05, level);
  ctx.fillStyle = S.level;
  ctx.fill();
  const tick = (a: number, from: number, width: number) => {
    ctx.beginPath();
    ctx.moveTo(-from * Math.sin(a), from * Math.cos(a));
    ctx.lineTo(-(DIAL - 0.07) * Math.sin(a), (DIAL - 0.07) * Math.cos(a));
    ctx.strokeStyle = S.tick;
    ctx.lineWidth = width;
    ctx.lineCap = 'butt';
    ctx.stroke();
  };
  for (const side of [-1, 1]) {
    tick(side * level, DIAL - 0.36, 0.04);
    for (let m = 0.5; leanFor(m) <= most + 1e-6; m += 0.5) tick(side * leanFor(m), DIAL - (m % 1 ? 0.17 : 0.24), 0.03);
  }
  ctx.lineCap = 'round';
  // It says so once they are, and why not if something props them up.
  const lean = GAIN * tilt;
  if (s.level >= DWELL) badge(ctx, [0, DIAL + 0.02], 'done');
  else if (Math.abs(lean) <= level && s.rested > 0.3 && (s.propped || s.pans.some((p) => p.propped))) badge(ctx, [0, DIAL + 0.02], 'propped');
  ctx.restore();
}

function paintNeedle(ctx: Ctx, s: Scale, tilt: number): void {
  const [x, y] = s.pivot;
  const lean = Math.max(-GAIN * MOST_TILT * DEG, Math.min(GAIN * MOST_TILT * DEG, GAIN * tilt));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean);
  ctx.beginPath();
  ctx.moveTo(-0.055, 0);
  ctx.lineTo(0, NEEDLE);
  ctx.lineTo(0.055, 0);
  ctx.closePath();
  ctx.fillStyle = S.needle;
  ctx.fill();
  ctx.strokeStyle = S.tick;
  ctx.lineWidth = 0.03;
  ctx.stroke();
  ctx.restore();
  disc(ctx, [x, y], 0.12, S.ironEdge);
  disc(ctx, [x, y], 0.08, S.brass);
}

/** A tick in a green disc, or a bar across a red one: not by their colours alone. */
function badge(ctx: Ctx, [x, y]: Vec, what: 'done' | 'propped'): void {
  disc(ctx, [x, y], 0.2, P.eye);
  disc(ctx, [x, y], 0.16, what === 'done' ? S.done : S.needle);
  ctx.beginPath();
  if (what === 'done') {
    ctx.moveTo(x - 0.08, y);
    ctx.lineTo(x - 0.02, y - 0.07);
    ctx.lineTo(x + 0.09, y + 0.07);
  } else {
    ctx.moveTo(x - 0.09, y);
    ctx.lineTo(x + 0.09, y);
  }
  ctx.strokeStyle = P.cream;
  ctx.lineWidth = 0.055;
  ctx.stroke();
}

// --------------------------------------------------------------- post and beam

function paintPost(ctx: Ctx, s: Scale, pass: 'shadow' | 'body'): void {
  const { shape, x, y, angle = 0 } = s.def;
  if (shape.kind !== 'box') return;
  const { w, h } = shape;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle * DEG);
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
  if (pass === 'shadow') {
    ctx.fillStyle = COLORS.shadow;
    ctx.fill();
    ctx.restore();
    return;
  }
  ctx.fillStyle = S.iron;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Light from the left, a foot at the bottom and a collar at the top.
  ctx.fillStyle = S.ironLight;
  ctx.fillRect(-w / 2 + w * 0.16, -h / 2, w * 0.2, h);
  ctx.fillStyle = S.ironEdge;
  ctx.fillRect(-w / 2, -h / 2, w, Math.min(0.16, h * 0.2));
  ctx.fillRect(-w / 2, h / 2 - Math.min(0.1, h * 0.12), w, 0.04);
  ctx.restore();
  ctx.strokeStyle = S.ironEdge;
  ctx.lineWidth = 0.05;
  ctx.strokeRect(-w / 2 + 0.025, -h / 2 + 0.025, w - 0.05, h - 0.05);
  ctx.restore();
}

function paintBeam(ctx: Ctx, s: Scale, tilt: number, pass: 'shadow' | 'body'): void {
  const long = s.arm + BEAM_END;
  ctx.save();
  ctx.translate(s.pivot[0], s.pivot[1]);
  ctx.rotate(tilt);
  ctx.beginPath();
  ctx.rect(-long, -BEAM_H / 2, 2 * long, BEAM_H);
  if (pass === 'shadow') {
    ctx.fillStyle = COLORS.shadow;
    ctx.fill();
    ctx.restore();
    return;
  }
  ctx.fillStyle = S.brass;
  ctx.fill();
  ctx.fillStyle = S.brassLight;
  ctx.fillRect(-long, BEAM_H * 0.08, 2 * long, BEAM_H * 0.24);
  ctx.strokeStyle = S.brassEdge;
  ctx.lineWidth = 0.04;
  ctx.strokeRect(-long + 0.02, -BEAM_H / 2 + 0.02, 2 * long - 0.04, BEAM_H - 0.04);
  // The pins that the pans hang from.
  for (const side of [-1, 1]) disc(ctx, [side * s.arm, 0], 0.045, S.brassEdge);
  ctx.restore();
}

// ------------------------------------------------------------------- the pans

function paintStrings(ctx: Ctx, s: Scale, ends: [Vec, Vec]): void {
  ctx.beginPath();
  for (const [x, y] of ends) {
    for (const side of [-1, 1]) {
      ctx.moveTo(x, y);
      ctx.lineTo(x + side * (s.wide / 2 - RIM_W / 2), y - s.drop + RIM_H);
    }
  }
  ctx.strokeStyle = S.string;
  ctx.lineWidth = 0.045;
  ctx.stroke();
}

/** A shallow tray, seen from the side: exactly what things lie on and bump into. */
function trayPath(ctx: Ctx, s: Scale, [x, y]: Vec): void {
  const [half, top] = [s.wide / 2, y - s.drop];
  ctx.beginPath();
  ctx.moveTo(x - half, top + RIM_H);
  ctx.lineTo(x - half + RIM_W, top + RIM_H);
  ctx.lineTo(x - half + RIM_W, top);
  ctx.lineTo(x + half - RIM_W, top);
  ctx.lineTo(x + half - RIM_W, top + RIM_H);
  ctx.lineTo(x + half, top + RIM_H);
  ctx.lineTo(x + half, top - PAN_T);
  ctx.lineTo(x - half, top - PAN_T);
  ctx.closePath();
}

function paintPan(ctx: Ctx, s: Scale, at: Vec, pass: 'shadow' | 'body'): void {
  const [half, top] = [s.wide / 2, at[1] - s.drop];
  const x = at[0];
  trayPath(ctx, s, at);
  if (pass === 'shadow') {
    ctx.fillStyle = COLORS.shadow;
    ctx.fill();
    return;
  }
  ctx.fillStyle = S.brass;
  ctx.fill();
  ctx.fillStyle = S.brassDark;
  ctx.fillRect(x - half, top - PAN_T, 2 * half, PAN_T * 0.4);
  trayPath(ctx, s, at);
  ctx.strokeStyle = S.brassEdge;
  ctx.lineWidth = 0.035;
  ctx.stroke();
}

function disc(ctx: Ctx, [x, y]: Vec, r: number, fill: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}
