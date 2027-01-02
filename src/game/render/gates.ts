import type { Game, Pose } from '../engine';
import type { Button, Gate } from '../gates';
import type { Hub } from '../gears';
import { pathLength, simplify } from '../geometry';
import { INK_CHOICES } from '../inks';
import { DOT_INK } from '../stroke';
import { BOARD_W, type Vec } from '../types';
import { paintSocket } from './bulb';
import { COLORS, INK_LOOKS, P, SH } from './theme';

/**
 * Buttons, gates and what joins them. Every gate has a sign of its own, and the buttons that open it carry the
 * same one. A rope runs from the button over a pulley to the gate, and a dashed outline shows where the
 * gate goes. Rope, pulley and outline are scenery: thin, flat and behind everything that can be touched.
 */
const G = {
  door: '#c4473a',
  doorDark: '#8e2c21',
  trim: '#fff1d6',
  trimEdge: '#7d2218',
  housing: '#4d5a66',
  housingLight: '#6d7c89',
  housingEdge: '#232b33',
  gauge: '#20262c',
  full: '#7ed04b',
  filling: '#f0c24f',
  preview: 'rgba(255, 250, 240, 0.55)',
  slack: '#8a6a45',
  ropeEdge: 'rgba(43, 26, 18, 0.75)',
  track: 'rgba(255, 250, 240, 0.22)',
};

/** Shapes first, colours second: the signs can be told apart without the colours. */
const SIGNS: Array<{ color: string; path: (ctx: CanvasRenderingContext2D, r: number) => void }> = [
  { color: '#c22f4d', path: heart },
  { color: '#1f6fb5', path: moon },
  { color: '#2e7d32', path: clover },
  { color: '#c76a00', path: star },
  { color: '#7340b0', path: diamond },
  { color: '#0d7a78', path: triangle },
];

const PULLEY_R = 0.27;

/** The game's typeface. Looked up once, as it never changes. */
let fontFamily: string | undefined;

export function paintGates(ctx: CanvasRenderingContext2D, game: Game, pose: Pose): void {
  const all = game.gates;
  if (!all) return;
  for (const g of all.gates) paintTrack(ctx, g);
  for (const g of all.gates) paintRope(ctx, g, placeOf(game, g, pose), game.height, game.gears?.hubs.filter((h) => h.gate === g) ?? []);
  for (const pass of ['shadow', 'body'] as const) {
    for (const g of all.gates) at(ctx, placeOf(game, g, pose), pass, () => paintGate(ctx, g, pass));
    for (const b of all.buttons) {
      const p = b.body.getPosition();
      at(ctx, { x: p.x, y: p.y, a: b.body.getAngle() }, pass, () => paintButton(ctx, b, pass, wouldAdd(game)));
    }
  }
}

function placeOf(game: Game, g: Gate, pose: Pose): Pose {
  return game.pose(game.pieces.find((p) => p.body === g.body)!, pose);
}

function at(ctx: CanvasRenderingContext2D, p: Pose, pass: 'shadow' | 'body', paint: () => void): void {
  ctx.save();
  if (pass === 'shadow') ctx.translate(SH[0], SH[1]);
  ctx.translate(p.x, p.y);
  ctx.rotate(p.a);
  paint();
  ctx.restore();
}

/** What the line in progress will weigh, so that the gauges can show whether it is enough yet. */
function wouldAdd({ stroke, strokeInk }: Game): number {
  if (!stroke || INK_CHOICES[strokeInk].gravityScale <= 0) return 0;
  return Math.max(DOT_INK, pathLength(simplify(stroke, 0.035)));
}

function box(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
}

// ------------------------------------------------------------ rope and track

/** Both ends of the way it slides, outlined, with arrowheads pointing where it will go. */
function paintTrack(ctx: CanvasRenderingContext2D, g: Gate): void {
  if (g.def.shape.kind !== 'box' || g.length === 0) return;
  const { w, h } = g.def.shape;
  const a = ((g.def.angle ?? 0) * Math.PI) / 180;
  for (const [x, y] of [g.from, g.to]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    box(ctx, w - 0.05, h - 0.05);
    ctx.fillStyle = G.track;
    ctx.fill();
    ctx.setLineDash([0.2, 0.15]);
    ctx.lineCap = 'butt';
    ctx.strokeStyle = COLORS.goalHalo;
    ctx.lineWidth = 0.1;
    ctx.stroke();
    // One that needs power takes it here, wherever the door is (see circuits.ts).
    const live = g.def.wired && x === g.from[0] && y === g.from[1];
    ctx.strokeStyle = live ? INK_LOOKS.copper.fill : G.doorDark;
    ctx.lineWidth = live ? 0.09 : 0.05;
    ctx.stroke();
    ctx.restore();
  }
}

/** The wheel hangs just past the far end of the track, or as near to there as the board allows. */
export function pulleyAt(g: Gate, height: number): Vec {
  if (g.def.shape.kind !== 'box') return g.to;
  const { w, h } = g.def.shape;
  const a = ((g.def.angle ?? 0) * Math.PI) / 180;
  const along = Math.abs(g.dir[0] * Math.cos(a) + g.dir[1] * Math.sin(a));
  const across = Math.abs(g.dir[1] * Math.cos(a) - g.dir[0] * Math.sin(a));
  const reach = Math.min(w / 2 / Math.max(along, 1e-6), h / 2 / Math.max(across, 1e-6)) + PULLEY_R + 0.12;
  const keep = PULLEY_R + 0.06;
  return [
    Math.min(BOARD_W - keep, Math.max(keep, g.to[0] + g.dir[0] * reach)),
    Math.min(height - keep, Math.max(keep, g.to[1] + g.dir[1] * reach)),
  ];
}

function paintRope(ctx: CanvasRenderingContext2D, g: Gate, now: Pose, height: number, hubs: Hub[]): void {
  if (g.length === 0) return;
  const { color } = SIGNS[g.sign % SIGNS.length];
  const wheel = pulleyAt(g, height);
  const line = (a: Vec, b: Vec, sag: number, taut: boolean) => {
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - sag, b[0], b[1]);
    ctx.strokeStyle = G.ropeEdge;
    ctx.lineWidth = 0.075;
    ctx.stroke();
    ctx.strokeStyle = taut ? color : G.slack;
    ctx.lineWidth = 0.035;
    ctx.stroke();
  };
  const winding = hubs.some((h) => h.spun > 0);
  line([now.x, now.y], wheel, 0, g.open || winding);
  for (const b of g.buttons) {
    const { x, y } = b.body.getPosition();
    // It hangs loose until the button is down, and is pulled tight then.
    const slack = Math.min(0.5, 0.09 * Math.hypot(x - wheel[0], y - wheel[1])) * (1 - b.sunk);
    line([x, y], wheel, slack, b.down);
  }
  for (const h of hubs) line(h.at, wheel, g.out > 0 ? 0 : Math.min(0.4, 0.06 * Math.hypot(h.at[0] - wheel[0], h.at[1] - wheel[1])), h.spun > 0);
  ctx.beginPath();
  ctx.arc(wheel[0], wheel[1], PULLEY_R, 0, Math.PI * 2);
  ctx.fillStyle = G.slack;
  ctx.fill();
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = 0.04;
  ctx.stroke();
  if (g.def.wired && !g.buttons.length && !hubs.length) paintSocket(ctx, ...wheel, PULLEY_R - 0.05, !g.off);
  else sign(ctx, g.sign, wheel, PULLEY_R - 0.05, g.open || winding);
}

// -------------------------------------------------------------------- pieces

/** A red barn door: planks, a pale frame, and its sign in the middle. */
function paintGate(ctx: CanvasRenderingContext2D, g: Gate, pass: 'shadow' | 'body'): void {
  if (g.def.shape.kind !== 'box') return;
  const { w, h } = g.def.shape;
  box(ctx, w, h);
  if (pass === 'shadow') {
    ctx.fillStyle = COLORS.shadow;
    ctx.fill();
    return;
  }
  ctx.save();
  ctx.fillStyle = G.door;
  ctx.fill();
  ctx.clip();
  const long = Math.max(w, h);
  const thick = Math.min(w, h);
  // Work in a frame where x runs along the door.
  if (h > w) ctx.rotate(Math.PI / 2);
  ctx.beginPath();
  for (let x = -long / 2 + 0.25; x < long / 2; x += 0.25) {
    ctx.moveTo(x, -thick / 2);
    ctx.lineTo(x, thick / 2);
  }
  ctx.strokeStyle = G.doorDark;
  ctx.lineWidth = 0.025;
  ctx.stroke();
  const rail = Math.min(0.16, thick * 0.2);
  ctx.strokeStyle = G.trim;
  ctx.lineCap = 'butt';
  if (thick > 0.9) {
    // Wide enough for the big X that every barn door has.
    ctx.beginPath();
    ctx.moveTo(-long / 2, -thick / 2);
    ctx.lineTo(long / 2, thick / 2);
    ctx.moveTo(-long / 2, thick / 2);
    ctx.lineTo(long / 2, -thick / 2);
    ctx.lineWidth = rail;
    ctx.stroke();
  }
  ctx.lineWidth = 2 * rail;
  ctx.strokeRect(-long / 2, -thick / 2, long, thick);
  ctx.restore();
  box(ctx, w, h);
  ctx.strokeStyle = G.trimEdge;
  ctx.lineWidth = 0.045;
  ctx.stroke();
  if (g.buttons.length === 0 && g.wound === undefined) return;
  ctx.rotate(-((g.def.angle ?? 0) * Math.PI) / 180);
  sign(ctx, g.sign, [0, 0], Math.min(0.32, thick / 2 - 0.01), g.open);
}

/**
 * A scale with a push-down top. The top is a gauge that fills up with the weight on it; the front has the sign
 * of its gate and the weight it takes. When it is pressed the rim closes over the cap, so that the
 * top stays where things are resting on it.
 */
function paintButton(ctx: CanvasRenderingContext2D, b: Button, pass: 'shadow' | 'body', coming: number): void {
  if (b.def.shape.kind !== 'box') return;
  const { w, h } = b.def.shape;
  if (pass === 'shadow') {
    box(ctx, w, h);
    ctx.fillStyle = COLORS.shadow;
    ctx.fill();
    return;
  }
  const cap = Math.min(0.22, h * 0.42);
  const inset = Math.min(0.09, w * 0.08);
  const top = h / 2;
  const rim = top - cap * (1 - 0.45 * b.sunk);
  ctx.save();
  // Cap: a dark slot that fills from left to right.
  const left = -w / 2 + inset;
  const wide = w - 2 * inset;
  ctx.fillStyle = G.gauge;
  ctx.fillRect(left, top - cap, wide, cap);
  const soon = Math.min(1, (b.weight + coming) / b.load);
  if (coming > 0 && soon > b.gauge) {
    ctx.fillStyle = G.preview;
    ctx.fillRect(left, top - cap, wide * soon, cap);
  }
  ctx.fillStyle = b.down ? G.full : G.filling;
  ctx.fillRect(left, top - cap, wide * b.gauge, cap);
  ctx.strokeStyle = G.housingEdge;
  ctx.lineWidth = 0.035;
  ctx.strokeRect(left, top - cap, wide, cap - 0.0175);
  // Housing.
  ctx.fillStyle = G.housing;
  ctx.fillRect(-w / 2, -h / 2, w, rim + h / 2);
  ctx.fillStyle = G.housingLight;
  ctx.fillRect(-w / 2, rim - 0.05, w, 0.05);
  ctx.strokeStyle = G.housingEdge;
  ctx.strokeRect(-w / 2 + 0.02, -h / 2 + 0.02, w - 0.04, rim + h / 2 - 0.02);
  // Front: sign, weight, and a padlock if it stays down.
  const face = h - cap;
  const mid = -h / 2 + face / 2;
  const r = Math.min(face / 2 - 0.02, w * 0.16);
  // Whichever way up it is, what it says can be read.
  if (Math.cos(((b.def.angle ?? 0) * Math.PI) / 180) < 0) {
    ctx.translate(0, 2 * mid);
    ctx.rotate(Math.PI);
  }
  const items = (b.sign !== null ? 1 : 0) + 1 + (b.def.button!.stays ? 1 : 0);
  const span = w / items;
  let x = -w / 2 + span / 2;
  if (b.sign !== null) {
    sign(ctx, b.sign, [x + 0.02, mid], r, b.down);
    x += span;
  }
  weightMark(ctx, [x, mid], face * 0.8, span * 0.96, b.load);
  if (b.def.button!.stays) padlock(ctx, [x + span, mid], face * 0.72, b.down);
  ctx.restore();
}

/** The weight it takes, in metres of line, next to a little squiggle of it. */
function weightMark(ctx: CanvasRenderingContext2D, [x, y]: Vec, size: number, room: number, load: number): void {
  ctx.save();
  ctx.translate(x, y);
  // Text is the one thing that must not be drawn y-up.
  ctx.scale(1, -1);
  const text = `${Number(load.toFixed(1))} m`;
  fontFamily ??= getComputedStyle(document.body).fontFamily;
  ctx.font = `700 1px ${fontFamily}`;
  const wide = ctx.measureText(text).width;
  const k = Math.min(size, room / wide);
  ctx.scale(k, k);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLORS.ink;
  ctx.fillText(text, 0, 0.06);
  ctx.restore();
}

function padlock(ctx: CanvasRenderingContext2D, [x, y]: Vec, size: number, shut: boolean): void {
  const w = size * 0.66;
  const body = size * 0.5;
  ctx.save();
  ctx.translate(x, y - size / 2);
  ctx.beginPath();
  const lift = shut ? 0 : size * 0.12;
  const s = w * 0.32;
  ctx.moveTo(-s, body + (shut ? 0 : lift));
  ctx.arc(0, body + size * 0.16 + lift, s, Math.PI, 0, true);
  if (shut) ctx.lineTo(s, body);
  ctx.strokeStyle = P.nail;
  ctx.lineWidth = size * 0.13;
  ctx.stroke();
  ctx.fillStyle = shut ? G.full : P.straw;
  ctx.fillRect(-w / 2, 0, w, body);
  ctx.restore();
}

/** The mark that says which button goes with which gate: a pale disc with a picture on it. It lights up when open. */
export function sign(ctx: CanvasRenderingContext2D, n: number, [x, y]: Vec, r: number, lit: boolean): void {
  // Past the last picture they start again in other colours.
  const { path } = SIGNS[n % SIGNS.length];
  const { color } = SIGNS[(n + Math.floor(n / SIGNS.length)) % SIGNS.length];
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = lit ? P.straw : COLORS.ink;
  ctx.fill();
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = Math.min(0.035, r * 0.2);
  ctx.stroke();
  ctx.beginPath();
  path(ctx, r * 0.72);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

// --------------------------------------------------------------------- signs

/** Each fits a circle of radius r. */
function heart(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.moveTo(0, -0.95 * r);
  ctx.bezierCurveTo(-1.5 * r, 0.1 * r, -0.85 * r, 1.25 * r, 0, 0.45 * r);
  ctx.bezierCurveTo(0.85 * r, 1.25 * r, 1.5 * r, 0.1 * r, 0, -0.95 * r);
}

function moon(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.arc(-0.05 * r, 0, r, 0.9, Math.PI * 2 - 0.9);
  ctx.arc(0.55 * r, 0, 0.78 * r, Math.PI * 2 - 1.6, 1.6, true);
}

function clover(ctx: CanvasRenderingContext2D, r: number): void {
  for (const [x, y] of [[0, 0.5], [-0.48, -0.12], [0.48, -0.12]]) {
    ctx.moveTo((x + 0.46) * r, y * r);
    ctx.arc(x * r, y * r, 0.46 * r, 0, Math.PI * 2);
  }
  ctx.moveTo(-0.3 * r, -r);
  ctx.lineTo(0.3 * r, -r);
  ctx.lineTo(0, 0.2 * r);
}

function polygon(ctx: CanvasRenderingContext2D, n: number, r: number, inner = 1): void {
  const all = inner < 1 ? 2 * n : n;
  for (let i = 0; i < all; i++) {
    const a = Math.PI / 2 + (i * 2 * Math.PI) / all;
    const d = inner < 1 && i % 2 ? r * inner : r;
    if (i) ctx.lineTo(d * Math.cos(a), d * Math.sin(a));
    else ctx.moveTo(d * Math.cos(a), d * Math.sin(a));
  }
  ctx.closePath();
}

function star(ctx: CanvasRenderingContext2D, r: number): void {
  polygon(ctx, 5, 1.12 * r, 0.45);
}

function diamond(ctx: CanvasRenderingContext2D, r: number): void {
  polygon(ctx, 4, 1.05 * r);
}

function triangle(ctx: CanvasRenderingContext2D, r: number): void {
  polygon(ctx, 3, 1.05 * r);
}
