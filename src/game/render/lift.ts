import type { Game, Pose } from '../engine';
import { HANGER, SMOULDER, WHEEL_R, ropeOf, type Lift, type Tackle } from '../lifts';
import type { Vec } from '../types';
import { paintTongues } from './flame';
import { COLORS, P, SH, TAU } from './theme';

/**
 * Lifts: a platform of planks in an iron bracket, and the rope from there over the wheels and down to the other one. Both ends of a
 * rope have the same colour, and where there is more than one pair the same mark as well. Rope and wheels are behind everything that
 * can be touched. Only the platform is solid.
 */
const L = {
  board: '#d9a463',
  boardDark: '#b9803f',
  boardEdge: '#5f3a18',
  iron: '#4d5a66',
  ironEdge: '#232b33',
  rope: '#ecd3a0',
  twist: '#a5793e',
  ropeEdge: '#4a2f17',
  wheel: '#a86f38',
  wheelEdge: '#3d2413',
  groove: '#6e4420',
};

/** Shapes first, colours second: the pairs can be told apart without the colours. */
const MARKS: Array<{ color: string; path: (ctx: Ctx, r: number) => void }> = [
  { color: '#c22f2f', path: (ctx, r) => polygon(ctx, r * 1.05, 4, 0) },
  { color: '#1f6fb5', path: (ctx, r) => ctx.arc(0, 0, r * 0.78, 0, TAU) },
  { color: '#2e7d32', path: (ctx, r) => polygon(ctx, r, 3, Math.PI / 2) },
];
/** For one that hangs by itself. */
const ALONE = '#8a6a45';

type Ctx = CanvasRenderingContext2D;

const colorOf = (t: Tackle) => (t.pair === null ? ALONE : MARKS[t.pair % MARKS.length].color);

export function paintLifts(ctx: Ctx, game: Game, clock: number, pose: Pose): void {
  const all = game.lifts;
  if (!all) return;
  const marked = all.tackles.filter((t) => t.pair !== null).length > 1;
  const place = (l: Lift): Pose => ({ ...game.pose(game.pieces.find((p) => p.body === l.body)!, pose) });
  for (const t of all.tackles) {
    const at = new Map(t.lifts.map((l) => [l, place(l)]));
    t.hubs.forEach((hub, i) => paintWheel(ctx, t, hub, i, at.get(t.lifts[i])!.y));
    if (t.cut) t.hubs.forEach((hub, i) => paintStub(ctx, t, hub, i));
    else paintRope(ctx, ropeOf(t, (l) => at.get(l)!.y), t.hubs);
    if (marked && t.pair !== null) for (const hub of t.hubs) paintMark(ctx, t.pair, hub, WHEEL_R * 0.62);
  }
  for (const pass of ['shadow', 'body'] as const) {
    for (const t of all.tackles) {
      for (const l of t.lifts) {
        const p = place(l);
        ctx.save();
        if (pass === 'shadow') ctx.translate(SH[0], SH[1]);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.a);
        paintPlatform(ctx, t, l, pass, marked);
        ctx.restore();
      }
    }
  }
  for (const t of all.tackles) {
    if (!t.lit) continue;
    const [x, y] = t.lit.at;
    const grown = Math.min(1, 0.5 + (all.time - t.lit.since) / SMOULDER);
    paintTongues(ctx, [{ x, y: y - 0.05, w: 0.26 * grown, h: 0.5 * grown, seed: 1, blown: [0, 0] }], clock);
  }
}

// ------------------------------------------------------------ rope and wheels

function paintWheel(ctx: Ctx, t: Tackle, [x, y]: Vec, i: number, height: number): void {
  // The arm it hangs from, nailed to the board above it.
  ctx.beginPath();
  ctx.roundRect(x - 0.09, y - 0.09, 0.18, WHEEL_R + 0.36, 0.08);
  ctx.fillStyle = L.iron;
  ctx.fill();
  ctx.strokeStyle = L.ironEdge;
  ctx.lineWidth = 0.035;
  ctx.stroke();
  disc(ctx, [x, y + WHEEL_R + 0.17], 0.045, P.nail);

  disc(ctx, [x + SH[0], y + SH[1]], WHEEL_R, COLORS.shadow);
  disc(ctx, [x, y], WHEEL_R + 0.02, L.wheelEdge);
  disc(ctx, [x, y], WHEEL_R - 0.02, L.groove);
  disc(ctx, [x, y], WHEEL_R - 0.07, L.wheel);
  // The spokes show how it turns with the rope, which comes down on one side of it.
  const side = Math.sign(t.lifts[i].from[0] - x);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(t.cut ? 0 : (side * height) / WHEEL_R);
  ctx.beginPath();
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI) / 3 + 0.3;
    const r = WHEEL_R - 0.08;
    ctx.moveTo(-r * Math.cos(a), -r * Math.sin(a));
    ctx.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  ctx.strokeStyle = L.wheelEdge;
  ctx.lineWidth = 0.035;
  ctx.stroke();
  ctx.restore();
  disc(ctx, [x, y], 0.1, L.wheelEdge);
  disc(ctx, [x, y], 0.07, colorOf(t));
}

function paintRope(ctx: Ctx, rope: Vec[], hubs: Vec[]): void {
  ctx.beginPath();
  if (hubs.length === 1) {
    ctx.moveTo(...rope[0]);
    ctx.lineTo(rope[1][0], rope[1][1] - WHEEL_R + 0.05);
  } else {
    // Up to the first wheel, round the top of it, across, round the top of the second and down.
    const angle = (p: Vec, hub: Vec) => Math.atan2(p[1] - hub[1], p[0] - hub[0]);
    const [ringA, onA, offA, onB, offB, ringB] = rope;
    const turn = onA[0] < hubs[0][0];
    ctx.moveTo(...ringA);
    ctx.lineTo(...onA);
    ctx.arc(...hubs[0], WHEEL_R, angle(onA, hubs[0]), angle(offA, hubs[0]), turn);
    ctx.lineTo(...onB);
    ctx.arc(...hubs[1], WHEEL_R, angle(onB, hubs[1]), angle(offB, hubs[1]), turn);
    ctx.lineTo(...ringB);
  }
  strokeRope(ctx);
}

/** The twist is that of the rope itself, so it can be seen to run over the wheels. */
function strokeRope(ctx: Ctx): void {
  ctx.lineCap = 'butt';
  for (const [color, width, dash] of [[L.ropeEdge, 0.115, []], [L.rope, 0.07, []], [L.twist, 0.07, [0.05, 0.13]]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash as unknown as number[]);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
}

/** What is left on the wheel once the rope has parted. */
function paintStub(ctx: Ctx, t: Tackle, [x, y]: Vec, i: number): void {
  const down = t.lifts[i].from[0];
  ctx.beginPath();
  if (down === x) {
    ctx.moveTo(x, y - WHEEL_R + 0.05);
    ctx.lineTo(x, y - WHEEL_R - 0.3);
  } else {
    ctx.moveTo(down, y - 0.45);
    ctx.lineTo(down, y);
    ctx.arc(x, y, WHEEL_R, down < x ? Math.PI : 0, Math.PI / 2, down < x);
  }
  strokeRope(ctx);
}

function paintMark(ctx: Ctx, pair: number, [x, y]: Vec, r: number): void {
  const { color, path } = MARKS[pair % MARKS.length];
  disc(ctx, [x, y], r + 0.025, P.eye);
  disc(ctx, [x, y], r, P.cream);
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  path(ctx, r * 0.78);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

// -------------------------------------------------------------------- platform

function paintPlatform(ctx: Ctx, t: Tackle, { w, h }: Lift, pass: 'shadow' | 'body', marked: boolean): void {
  if (pass === 'shadow') {
    ctx.fillStyle = COLORS.shadow;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    return;
  }
  // The bracket is behind whoever stands on the platform.
  const foot = Math.max(0.2, w / 2 - 0.16);
  const ring = h / 2 + HANGER;
  ctx.beginPath();
  ctx.moveTo(-foot, h / 2);
  ctx.lineTo(0, ring);
  ctx.lineTo(foot, h / 2);
  for (const [color, width] of [[L.ironEdge, 0.1], [L.iron, 0.05]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  if (t.cut) {
    ctx.beginPath();
    ctx.moveTo(0, ring);
    ctx.quadraticCurveTo(0.04, ring + 0.2, 0.18, ring + 0.24);
    strokeRope(ctx);
  }
  ctx.beginPath();
  ctx.arc(0, ring, 0.075, 0, TAU);
  ctx.strokeStyle = L.ironEdge;
  ctx.lineWidth = 0.06;
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = L.board;
  ctx.fill();
  ctx.clip();
  // Boards laid across, seen from the end, on a beam along the bottom.
  const n = Math.max(3, Math.round(w / 0.34));
  ctx.beginPath();
  for (let i = 1; i < n; i++) {
    ctx.moveTo(-w / 2 + (i * w) / n, h / 2);
    ctx.lineTo(-w / 2 + (i * w) / n, -h * 0.12);
  }
  ctx.strokeStyle = L.boardEdge;
  ctx.lineWidth = 0.03;
  ctx.stroke();
  ctx.fillStyle = L.boardDark;
  ctx.fillRect(-w / 2, -h / 2, w, h * 0.38);
  // Iron shoes in the colour of the rope's other end.
  const shoe = Math.min(0.22, w * 0.14);
  ctx.fillStyle = colorOf(t);
  for (const x of [-w / 2, w / 2 - shoe]) ctx.fillRect(x, -h / 2, shoe, h);
  ctx.strokeStyle = L.boardEdge;
  ctx.lineWidth = 0.025;
  for (const x of [-w / 2 + shoe, w / 2 - shoe]) {
    ctx.beginPath();
    ctx.moveTo(x, -h / 2);
    ctx.lineTo(x, h / 2);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = L.boardEdge;
  ctx.lineWidth = 0.045;
  ctx.strokeRect(-w / 2 + 0.02, -h / 2 + 0.02, w - 0.04, h - 0.04);
  if (marked && t.pair !== null) paintMark(ctx, t.pair, [0, 0], Math.min(0.19, h * 0.62));
}

// -------------------------------------------------------------------- shapes

function disc(ctx: Ctx, [x, y]: Vec, r: number, fill: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}

function polygon(ctx: Ctx, r: number, n: number, from: number): void {
  for (let i = 0; i < n; i++) {
    const a = from + (i * TAU) / n;
    if (i) ctx.lineTo(r * Math.cos(a), r * Math.sin(a));
    else ctx.moveTo(r * Math.cos(a), r * Math.sin(a));
  }
  ctx.closePath();
}

/** The mark of a pair in the size of an icon, for the editor. */
export const paintPairMark = (ctx: Ctx, pair: number, r: number): void => paintMark(ctx, pair, [0, 0], r);
