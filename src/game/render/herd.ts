import { dogParts, sheepParts } from '../animals';
import type { Game, Pose } from '../engine';
import { SHY, TURN, type Dog, type Herd, type Sheep } from '../herd';
import { BOARD_W, type Vec } from '../types';
import { COLORS, P, SH, TAU, strokeMark, trace } from './theme';

/**
 * The sheepdog and the sheep, painted in a frame of their own, one unit long and facing right, on the outline that they collide with
 * (animals.ts). Their legs go by how far they have run. And the pennant that shows where the dog has been sent.
 */
const C = {
  coat: '#45404e',
  far: '#2f2b36',
  edge: '#1d1922',
  white: '#fbf3e4',
  shade: '#cfc5bb',
  tan: '#c98b52',
  tongue: '#ee7f8b',
  wool: '#fbf1dc',
  woolDark: '#e2d2b1',
  woolEdge: '#8c7750',
  face: '#57464a',
  faceEdge: '#2b2023',
};
type Ctx = CanvasRenderingContext2D;

const [TAIL, , BACK, NECK, HEAD, MUZZLE] = dogParts(1, 1);
const [, , , FACE] = sheepParts(1, 1);
const SOLE = -0.35;

function fill(ctx: Ctx, parts: Vec[][], color: string, edge?: string, width = 0.04): void {
  ctx.beginPath();
  for (const part of parts) trace(ctx, part);
  // Edge first: filling over it leaves only the outer half, so the joins between parts don't show.
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.fill();
}

function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string, turn = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
}

function line(ctx: Ctx, pts: Vec[], color: string, width: number): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** Turn what is painted about a point. */
function about(ctx: Ctx, [x, y]: Vec, turn: number, paint: () => void): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.translate(-x, -y);
  paint();
  ctx.restore();
}

interface Leg {
  far: boolean;
  top: number;
  foot: number;
  lift: number;
}

/** Where the feet are: near and far, hind and front, each with its share of the step. `still` is for people who prefer less motion. */
function legsOf(at: ReadonlyArray<{ x: number; far: boolean; at: number }>, steps: number, reach: number, high: number, { walked, w, pace }: Dog | Sheep, still: boolean): Leg[] {
  const stride = still ? 0 : Math.min(1, pace / 0.6);
  return at.map(({ x, far, at }) => {
    const t = ((walked / w) * steps + at) * TAU;
    return { far, top: x, foot: x + stride * reach * Math.cos(t), lift: stride * high * Math.max(0, -Math.sin(t)) };
  });
}

/** `still` is for people who prefer less motion: they glide. */
export function paintHerd(ctx: Ctx, game: Game, still: boolean, pose: Pose): void {
  const { herd } = game;
  if (!herd) return;
  for (const shadow of [true, false]) {
    const put = (r: Dog | Sheep, paint: () => void) => {
      if (!r.body.isActive()) return;
      const p = game.pose(game.pieces.find((q) => q.body === r.body)!, pose);
      ctx.save();
      if (shadow) ctx.translate(SH[0], SH[1]);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      // While one turns it is seen from the front for a moment.
      const round = r.turning && !still ? Math.max(0.35, (2 * r.turning) / TURN - 1) : 1;
      ctx.scale(r.dir * r.w * round, r.w);
      ctx.lineJoin = ctx.lineCap = 'round';
      paint();
      ctx.restore();
    };
    for (const s of herd.sheep) put(s, () => paintSheep(ctx, herd, s, still, shadow));
    for (const d of herd.dogs) put(d, () => paintDog(ctx, herd, d, still, shadow));
  }
}

// ---------------------------------------------------------------- the dog

const DOG_LEGS = [
  { x: -0.2, far: true, at: 0.12 },
  { x: 0.27, far: true, at: 0.62 },
  { x: -0.28, far: false, at: 0 },
  { x: 0.2, far: false, at: 0.5 },
];
/** Down at the back, with his hind leg folded up beside him. */
const SITTING: Vec[] = [[0.05, -0.35], [0.12, -0.22], [0.31, -0.2], [0.38, -0.06], [0.3, 0.08], [-0.2, 0.06], [-0.34, 0], [-0.38, -0.12], [-0.37, -0.35]];
const PRICKED: Vec[] = [[0.2, 0.23], [0.31, 0.25], [0.25, 0.37], [0.21, 0.36]];
const FOLDED: Vec[] = [[0.2, 0.24], [0.3, 0.26], [0.27, 0.33], [0.17, 0.3], [0.17, 0.24]];
const BACKWARDS: Vec[] = [[0.27, 0.27], [0.24, 0.2], [0.1, 0.2], [0.12, 0.25], [0.2, 0.28]];
/** How often he pants (1/s), and when his tail has done wagging (s). */
const PANTS = 3;

function paintDog(ctx: Ctx, { time }: Herd, d: Dog, still: boolean, shadow: boolean): void {
  const thin = 0.05 / d.w;
  const runs = d.pace > 0.1 && d.stands;
  // Before he has been told anything he sits as well, and looks up at the player.
  const sits = !runs && d.stands && !d.turning && !d.pricked && (d.there || !d.order);
  const legs = legsOf(DOG_LEGS, 0.85, 0.15, 0.09, d, still).filter((l) => !sits || l.top > 0);
  const leg = ({ top, foot, lift }: Leg): Vec[] => [[top - 0.075, -0.1], [foot - 0.045, SOLE + lift], [foot + 0.055, SOLE + lift], [top + 0.075, -0.1]];
  const trunk = sits ? SITTING : BACK;
  const nod = sits ? 0.1 + (still || !d.there ? 0 : 0.025 * Math.sin(time * PANTS * TAU)) : runs ? -0.12 : d.pricked ? 0.14 : 0;
  const ear = d.pricked ? PRICKED : runs ? BACKWARDS : sits && d.there ? FOLDED : PRICKED;
  const wag = still || !(sits && d.there) ? 0 : 0.16 * Math.sin(time * 16);
  const head = (paint: () => void) => about(ctx, [0.24, 0.08], nod, paint);
  const tail = (paint: () => void) => about(ctx, [-0.34, 0], (sits ? 0.75 : d.pricked ? -0.35 : runs ? 0.05 : 0.5) + wag, paint);
  if (shadow) {
    fill(ctx, [...legs.map(leg), trunk, NECK], COLORS.shadow);
    tail(() => fill(ctx, [TAIL], COLORS.shadow));
    return head(() => fill(ctx, [HEAD, MUZZLE, ear], COLORS.shadow));
  }
  const paw = ({ foot, lift }: Leg, color: string) =>
    fill(ctx, [[[foot - 0.047, SOLE + lift], [foot - 0.055, SOLE + lift + 0.075], [foot + 0.055, SOLE + lift + 0.075], [foot + 0.058, SOLE + lift]]], color);
  for (const l of legs.filter((q) => q.far)) {
    fill(ctx, [leg(l)], C.far, C.edge, thin);
    paw(l, C.shade);
  }
  tail(() => {
    fill(ctx, [TAIL], C.coat, C.edge, thin);
    fill(ctx, [[[-0.42, 0.05], [-0.4, 0.13], [-0.44, 0.165], [-0.495, 0.12], [-0.475, 0.03]]], C.white);
  });
  head(() => fill(ctx, [HEAD, MUZZLE, ear], C.edge, C.edge, thin));
  const near = legs.filter((q) => !q.far);
  fill(ctx, [trunk, NECK, ...near.map(leg)], C.coat, C.edge, thin);
  for (const l of near) paw(l, C.white);
  ctx.save();
  ctx.beginPath();
  trace(ctx, trunk);
  trace(ctx, NECK);
  ctx.clip();
  // The white ruff, all the way down his chest.
  fill(ctx, [[[0.14, 0.24], [0.13, 0.1], [0.2, -0.03], [0.24, -0.2], [0.42, -0.2], [0.42, 0.24]]], C.white);
  ctx.restore();
  if (sits) {
    line(ctx, [[-0.05, -0.33], [-0.08, -0.2], [-0.18, -0.13], [-0.28, -0.16]], C.edge, 0.016);
    fill(ctx, [[[-0.2, SOLE], [-0.2, -0.29], [0.03, -0.29], [0.06, SOLE]]], C.white, C.edge, 0.016);
  }
  head(() => {
    fill(ctx, [HEAD, MUZZLE], C.coat);
    // The blaze between his eyes, and the muzzle.
    fill(ctx, [[[0.36, 0.265], [0.33, 0.28], [0.36, 0.16], [0.3, 0.1], [0.34, 0.066], [0.48, 0.09], [0.5, 0.14], [0.42, 0.2]]], C.white);
    if (sits && d.there) {
      // Out of breath.
      const out = still ? 0.05 : 0.045 + 0.015 * Math.sin(time * PANTS * TAU);
      fill(ctx, [[[0.4, 0.1], [0.46, 0.105], [0.455, 0.1 - out], [0.43, 0.085 - out], [0.405, 0.1 - out]]], C.tongue, C.edge, 0.014);
    }
    line(ctx, [[0.47, 0.105], [0.39, 0.1], [0.36, 0.115]], C.edge, 0.015);
    oval(ctx, 0.49, 0.145, 0.022, 0.02, C.edge);
    oval(ctx, 0.355, 0.195, 0.027, 0.03, C.white);
    oval(ctx, 0.362, 0.195, 0.018, 0.023, P.eye);
    oval(ctx, 0.369, 0.204, 0.007, 0.008, '#fff');
    oval(ctx, 0.345, 0.243, 0.02, 0.011, C.tan, 0.2);
    fill(ctx, [ear], C.coat, C.edge, 0.016);
    if (ear === PRICKED) fill(ctx, [[[0.225, 0.25], [0.275, 0.262], [0.24, 0.33]]], C.tan);
  });
  // The collar, with a tag to it.
  line(ctx, [[0.17, 0.13], [0.24, 0.055], [0.35, 0.05]], P.barn, 0.042);
  oval(ctx, 0.29, 0.025, 0.024, 0.024, P.straw);
  // One bark, for those who can't hear it.
  if (d.pricked) for (const r of [0.07, 0.12]) arc(ctx, 0.53, 0.19, r, -0.6, 0.8);
}

function arc(ctx: Ctx, x: number, y: number, r: number, from: number, to: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, from, to);
  ctx.strokeStyle = COLORS.inkEdge;
  ctx.lineWidth = 0.05;
  ctx.stroke();
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 0.024;
  ctx.stroke();
}

// -------------------------------------------------------------- the sheep

const SHEEP_LEGS = [
  { x: -0.13, far: true, at: 0.5 },
  { x: 0.24, far: true, at: 0 },
  { x: -0.23, far: false, at: 0 },
  { x: 0.14, far: false, at: 0.5 },
];
/** Its fleece, in tufts: middle and size. */
const TUFTS: Array<[number, number, number]> = [
  [-0.31, 0.08, 0.17], [-0.38, -0.02, 0.11], [-0.18, 0.13, 0.15], [0, 0.07, 0.15], [0.17, 0.14, 0.15], [0.26, 0.06, 0.13],
  [-0.29, -0.09, 0.11], [-0.11, -0.09, 0.13], [0.08, -0.09, 0.13], [0.24, -0.08, 0.12],
];
const CURLS: Vec[] = [[-0.3, 0.1], [-0.13, 0.02], [0.05, 0.1], [-0.2, -0.07], [0.09, -0.07], [0.2, 0.05]];

function tufts(ctx: Ctx, all: Array<[number, number, number]>, color: string, edge?: string, width = 0.04): void {
  ctx.beginPath();
  for (const [x, y, r] of all) {
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, TAU);
  }
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.fill();
}

function paintSheep(ctx: Ctx, herd: Herd, s: Sheep, still: boolean, shadow: boolean): void {
  const { time } = herd;
  const thin = 0.05 / s.w;
  const legs = legsOf(SHEEP_LEGS, 1.5, 0.11, 0.07, s, still);
  const leg = ({ top, foot, lift }: Leg): Vec[] => [[top - 0.045, -0.12], [foot - 0.032, SOLE + lift], [foot + 0.036, SOLE + lift], [top + 0.045, -0.12]];
  const dithers = herd.isDithering(s) || s.leaps === 'edge';
  const scared = s.runs !== 0 || s.afraid;
  const shivers = !still && scared && !s.pace && herd.busy ? 0.008 * Math.sin(time * 70) : 0;
  // It leans back from the edge, and looks down it.
  const lean = dithers && s.dithers && !still ? 0.05 + 0.04 * Math.sin(time * 14) : 0;
  ctx.translate(shivers - lean * 0.6, 0);
  const nod = dithers ? -0.45 : s.pace ? 0.12 : scared ? 0.16 : 0;
  const head = (paint: () => void) => about(ctx, [0.27, 0.08], nod, paint);
  if (shadow) {
    fill(ctx, legs.map(leg), COLORS.shadow);
    tufts(ctx, TUFTS, COLORS.shadow);
    return head(() => fill(ctx, [FACE], COLORS.shadow));
  }
  for (const l of legs.filter((q) => q.far)) fill(ctx, [leg(l)], C.faceEdge, C.faceEdge, thin);
  for (const l of legs.filter((q) => !q.far)) fill(ctx, [leg(l)], C.face, C.faceEdge, thin);
  tufts(ctx, [[-0.45, 0.05, 0.05]], C.wool, C.woolEdge, thin);
  tufts(ctx, TUFTS, C.wool, C.woolEdge, thin);
  ctx.save();
  ctx.beginPath();
  for (const [x, y, r] of TUFTS) {
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, TAU);
  }
  ctx.clip();
  oval(ctx, -0.05, -0.23, 0.42, 0.08, C.woolDark);
  ctx.restore();
  for (const [x, y] of CURLS) {
    ctx.beginPath();
    ctx.arc(x, y, 0.045, 0.2, Math.PI * 1.15);
    ctx.strokeStyle = C.woolDark;
    ctx.lineWidth = 0.024;
    ctx.stroke();
  }
  head(() => {
    // The ear hangs, and flies when it runs.
    const flap = s.pace && !still ? 0.5 + 0.2 * Math.sin((s.walked / s.w) * 1.5 * TAU) : 0;
    ctx.beginPath();
    ctx.ellipse(0.385, 0.05, 0.1, 0.16, 0.45, 0, TAU);
    ctx.strokeStyle = C.faceEdge;
    ctx.lineWidth = thin;
    ctx.stroke();
    ctx.fillStyle = C.face;
    ctx.fill();
    oval(ctx, 0.435, -0.045, 0.045, 0.045, '#75605f');
    oval(ctx, 0.458, -0.035, 0.012, 0.009, C.faceEdge, 0.4);
    line(ctx, scared ? [[0.41, -0.085], [0.435, -0.07], [0.46, -0.085]] : [[0.4, -0.06], [0.425, -0.08], [0.455, -0.075]], C.faceEdge, 0.013);
    const wide = scared ? 1.35 : 1;
    oval(ctx, 0.41, 0.085, 0.03 * wide, 0.034 * wide, '#fff');
    oval(ctx, 0.418 - (scared ? 0.012 : 0), 0.085, 0.017, 0.021, P.eye);
    tufts(ctx, [[0.31, 0.175, 0.07], [0.385, 0.19, 0.055]], C.wool, C.woolEdge, 0.02);
    tufts(ctx, [[0.31, 0.175, 0.07], [0.385, 0.19, 0.055]], C.wool);
    about(ctx, [0.32, 0.12], flap, () => {
      ctx.beginPath();
      ctx.ellipse(0.275, 0.06, 0.036, 0.085, -0.45, 0, TAU);
      ctx.fillStyle = C.face;
      ctx.fill();
      ctx.strokeStyle = C.faceEdge;
      ctx.lineWidth = 0.018;
      ctx.stroke();
    });
  });
  if (scared) paintFright(ctx, dithers || s.cornered || !s.pace);
}

/** What fright looks like: lines that stand up from its head, and drops of sweat if it can't get away. */
function paintFright(ctx: Ctx, sweats: boolean): void {
  ctx.beginPath();
  for (const [a, r] of [[0.75, 0.13], [1.35, 0.15], [1.95, 0.13]]) {
    ctx.moveTo(0.36 + 0.12 * Math.cos(a), 0.2 + 0.12 * Math.sin(a));
    ctx.lineTo(0.36 + (0.12 + r) * Math.cos(a), 0.2 + (0.12 + r) * Math.sin(a));
  }
  ctx.strokeStyle = COLORS.inkEdge;
  ctx.lineWidth = 0.062;
  ctx.stroke();
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 0.032;
  ctx.stroke();
  if (!sweats) return;
  for (const [x, y] of [[0.09, 0.36], [-0.02, 0.29]]) {
    ctx.beginPath();
    ctx.moveTo(x - 0.02, y + 0.07);
    ctx.quadraticCurveTo(x + 0.045, y, x + 0.01, y - 0.025);
    ctx.quadraticCurveTo(x - 0.04, y - 0.03, x - 0.02, y + 0.07);
    ctx.fillStyle = '#a9e4fa';
    ctx.fill();
    ctx.strokeStyle = '#1d5a80';
    ctx.lineWidth = 0.016;
    ctx.stroke();
  }
}

// -------------------------------------------------------------- the order

/** How high the pole is (m). */
const POLE = 0.95;
/** A spot this far off the ground (m) is joined to the pennant with dots. */
const HIGH = 0.5;

/** Where the dog is off to. While a line is being drawn, where he would go if it ended there, and how near is too near for the sheep. */
export function paintOrders(ctx: Ctx, game: Game): void {
  const { herd } = game;
  if (!herd?.dogs.length || game.status === 'won' || game.status === 'lost') return;
  const pen = game.stroke?.at(-1);
  if (pen) return paintPennant(ctx, herd, pen, herd.sheep.length > 0, 0.75);
  const dogs = herd.dogs.filter((d) => d.order && !d.there && d.body.isActive());
  if (dogs.length) paintPennant(ctx, herd, dogs[0].order!, false, 1);
}

function paintPennant(ctx: Ctx, herd: Herd, [x, top]: Vec, near: boolean, alpha: number): void {
  const y = herd.groundUnder([x, top]);
  ctx.save();
  ctx.globalAlpha = alpha;
  if (near) {
    // From edge to edge of what the sheep keep out of.
    const far = Math.max(...herd.dogs.map((d) => d.w / 2)) + SHY;
    const ends = [Math.max(0.1, x - far), Math.min(BOARD_W - 0.1, x + far)];
    ctx.setLineDash([0.12, 0.14]);
    ctx.beginPath();
    ctx.moveTo(ends[0], y + 0.1);
    ctx.lineTo(ends[1], y + 0.1);
    strokeMark(ctx, 0.045, 'ink');
    ctx.setLineDash([]);
    ctx.beginPath();
    for (const e of ends) {
      ctx.moveTo(e, y + 0.02);
      ctx.lineTo(e, y + 0.42);
    }
    strokeMark(ctx, 0.05, 'ink');
  }
  if (top - y > POLE + HIGH) {
    ctx.setLineDash([0.02, 0.2]);
    ctx.beginPath();
    ctx.moveTo(x, top - 0.15);
    ctx.lineTo(x, y + POLE + 0.1);
    strokeMark(ctx, 0.05, 'ink');
    ctx.setLineDash([]);
  }
  pennant(ctx, x, y);
  ctx.restore();
}

/** A paw print on a red pennant. Close to the right edge it blows the other way. */
export function pennant(ctx: Ctx, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, POLE);
  ctx.strokeStyle = P.timberEdge;
  ctx.lineWidth = 0.11;
  ctx.stroke();
  ctx.strokeStyle = P.wood;
  ctx.lineWidth = 0.055;
  ctx.stroke();
  if (x > BOARD_W - 0.85) ctx.scale(-1, 1);
  fill(ctx, [[[0.03, POLE], [0.03, POLE - 0.5], [0.76, POLE - 0.25]]], P.barn, P.timberEdge, 0.09);
  oval(ctx, 0.22, POLE - 0.28, 0.085, 0.07, COLORS.ink);
  for (const [px, py] of [[0.13, -0.19], [0.2, -0.155], [0.28, -0.165], [0.335, -0.225]]) oval(ctx, px, POLE + py, 0.032, 0.038, COLORS.ink);
  ctx.restore();
}

/** For the one that is asleep (hush.ts). */
export { C as DOG, about, fill, line, oval, paintDog };
