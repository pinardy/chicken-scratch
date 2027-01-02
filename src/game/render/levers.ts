import type { Game, Pose } from '../engine';
import { DEG } from '../geometry';
import type { Lever, Tie } from '../levers';
import type { Vec } from '../types';
import type { Wind } from '../yard';
import { pulleyAt } from './gates';
import { COLORS, P, SH, TAU, strokeMark, type Overlay } from './theme';

/*
 * Levers, and what each is tied to. A lever has a knob and a square plate with a picture on it, a plate like that is on everything it moves, and
 * a cord runs from the one to the other. The plates of what is on, open or turned round are lit. Round plates are the buttons' (gates.ts).
 */

type Ctx = CanvasRenderingContext2D;

const L = {
  iron: '#4d5a66',
  ironLight: '#74848f',
  ironEdge: '#232b33',
  slot: '#1b2127',
  handle: '#c9d2d8',
  spent: '#8b949b',
  cordEdge: 'rgba(43, 26, 18, 0.7)',
};

/** Shapes first, colours second: the plates can be told apart without the colours. None of them is a button's. */
const PLATES: Array<{ color: string; path: (ctx: Ctx, r: number) => void }> = [
  { color: '#0b7f86', path: ring },
  { color: '#8b3fae', path: cross },
  { color: '#c45f00', path: zigzag },
  { color: '#2a62b8', path: drop },
];
const plateOf = (n: number) => PLATES[n % PLATES.length];

/** How far the handle leans to either side, unless its box is too narrow for that. */
const LEAN = 34 * DEG;
const KNOB = 0.14;

const sizeOf = (l: Lever): Vec => (l.piece.def.shape.kind === 'box' ? [l.piece.def.shape.w, l.piece.def.shape.h] : [0.8, 1]);

/** On the backdrop, which is painted once: the cords, which go to where something is fixed that it moves. */
export function paintLeversStatic(ctx: Ctx, game: Game): void {
  const { levers } = game.levers!;
  ctx.save();
  ctx.lineCap = 'round';
  for (const l of levers) {
    const from = l.piece.body.getPosition();
    for (const t of l.ties) {
      for (const [x, y] of endsOf(t, game)) {
        const sag = Math.min(0.5, 0.07 * Math.hypot(x - from.x, y - from.y));
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.quadraticCurveTo((from.x + x) / 2, (from.y + y) / 2 - sag, x, y);
        ctx.strokeStyle = L.cordEdge;
        ctx.lineWidth = 0.085;
        ctx.stroke();
        ctx.setLineDash([0.2, 0.14]);
        ctx.strokeStyle = COLORS.ink;
        ctx.lineWidth = 0.05;
        ctx.stroke();
        ctx.strokeStyle = plateOf(l.sign).color;
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }
  ctx.restore();
}

/** Where the cords to this end: none of it ever moves. */
function endsOf({ piece, gate, tackle }: Tie, game: Game): Vec[] {
  if (gate) return [pulleyAt(gate, game.height)];
  if (tackle) return tackle.hubs.slice(0, 1);
  return [[piece.def.x, piece.def.y]];
}

/** Behind the pieces: the levers themselves, and how far a fan that stands still would blow. */
export function paintLeversBack(ctx: Ctx, game: Game, _overlay: Overlay, _pose: Pose): void {
  const all = game.levers!;
  for (const t of all.ties()) {
    const fan = t.machine?.off && game.yard?.winds.find((w) => w === t.machine);
    if (fan) paintReach(ctx, fan);
  }
  for (const l of all.levers) {
    const { x, y } = l.piece.body.getPosition();
    for (const pass of ['shadow', 'body'] as const) {
      ctx.save();
      if (pass === 'shadow') ctx.translate(SH[0], SH[1]);
      ctx.translate(x, y);
      ctx.rotate(l.piece.body.getAngle());
      paintLever(ctx, l, pass, all.left > 0);
      ctx.restore();
    }
  }
}

function paintLever(ctx: Ctx, l: Lever, pass: 'shadow' | 'body', usable: boolean): void {
  const [w, h] = sizeOf(l);
  const base = h * 0.46;
  const foot = -h / 2;
  const pivot = foot + base - 0.06;
  const long = h / 2 - pivot - KNOB - 0.02;
  const lean = Math.min(LEAN, Math.asin(Math.max(0, Math.min(1, (w / 2 - KNOB) / long))));
  // To the left as it was to begin with, and eased on its way over.
  const t = l.swung * l.swung * (3 - 2 * l.swung);
  const a = lean * (1 - 2 * t);
  const knob: Vec = [-Math.sin(a) * long, pivot + Math.cos(a) * long];
  const housing = () => {
    ctx.beginPath();
    ctx.roundRect(-w / 2, foot, w, base, [0, 0, 0.12, 0.12]);
  };
  const { color } = plateOf(l.sign);
  ctx.lineCap = 'round';
  if (pass === 'shadow') {
    ctx.fillStyle = ctx.strokeStyle = COLORS.shadow;
    housing();
    ctx.fill();
    disc(ctx, knob, KNOB);
    ctx.fill();
    return;
  }
  // Handle first, as it goes down into the housing.
  ctx.beginPath();
  ctx.moveTo(0, pivot);
  ctx.lineTo(...knob);
  ctx.strokeStyle = L.ironEdge;
  ctx.lineWidth = 0.15;
  ctx.stroke();
  ctx.strokeStyle = L.handle;
  ctx.lineWidth = 0.08;
  ctx.stroke();
  disc(ctx, knob, KNOB);
  ctx.fillStyle = L.ironEdge;
  ctx.fill();
  disc(ctx, knob, KNOB - 0.03);
  ctx.fillStyle = usable ? color : L.spent;
  ctx.fill();
  disc(ctx, [knob[0] - 0.035, knob[1] + 0.035], 0.03);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.fill();

  housing();
  ctx.fillStyle = L.iron;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = L.ironLight;
  ctx.fillRect(-w / 2, foot + base - 0.07, w, 0.07);
  ctx.fillStyle = L.slot;
  ctx.fillRect(-w * 0.28, foot + base - 0.05, w * 0.56, 0.05);
  ctx.restore();
  housing();
  ctx.strokeStyle = L.ironEdge;
  ctx.lineWidth = 0.04;
  ctx.stroke();
  const r = Math.min(0.2, (base - 0.1) / 2, w / 2 - 0.05);
  ctx.translate(0, foot + 0.03 + r);
  ctx.rotate(-l.piece.body.getAngle());
  paintPlate(ctx, l.sign, [0, 0], r, l.over);
}

/** In front of the pieces and of what has been drawn: the plates on everything that is tied to a lever. */
export function paintLevers(ctx: Ctx, game: Game, _overlay: Overlay, pose: Pose): void {
  const all = game.levers!;
  const seen = new Map<Tie['piece'], number>();
  for (const l of all.levers) {
    for (const t of l.ties) {
      // Two levers for one thing: their plates side by side.
      const n = seen.get(t.piece) ?? 0;
      seen.set(t.piece, n + 1);
      if (t.tackle?.braked) for (const hub of t.tackle.hubs) paintBrake(ctx, hub);
      for (const [[x, y], r] of platesOn(t, game, pose)) paintPlate(ctx, l.sign, [x + n * 2.3 * r, y], r, all.isOn(t));
    }
  }
  if (!all.chosen) return;
  const { x, y } = all.chosen.piece.body.getPosition();
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, 0.8, 0, TAU);
  ctx.setLineDash([0.2, 0.15]);
  strokeMark(ctx, 0.06, 'ink');
  ctx.restore();
}

/** Where the plates of this go, and how large they are. */
function platesOn({ piece, gate, belt, tackle }: Tie, game: Game, pose: Pose): Array<[Vec, number]> {
  const { def, body } = piece;
  if (tackle) return tackle.hubs.map((at): [Vec, number] => [at, 0.19]);
  if (def.shape.kind === 'mill') return [[[def.x, def.y], 0.17]];
  if (def.shape.kind !== 'box') return [];
  const { w, h } = def.shape;
  const p = game.pose(piece, pose);
  const [c, s] = [Math.cos(p.a), Math.sin(p.a)];
  const on = (x: number, y: number): Vec => [p.x + c * x - s * y, p.y + s * x + c * y];
  if (gate || belt) {
    const r = Math.min(0.24, Math.min(w, h) / 2 - 0.03);
    // Its middle may be taken by the sign of a button.
    const marked = gate ? gate.buttons.length > 0 || gate.wound !== undefined : belt!.sign !== null;
    const out = marked ? Math.max(w, h) * 0.28 : 0;
    const door: [Vec, number] = [w > h ? on(-out, 0) : on(0, -out), r];
    return gate && !marked && !def.wired ? [door, [pulleyAt(gate, game.height), 0.22]] : [door];
  }
  if (def.hub) return [[[body.getPosition().x, body.getPosition().y - w / 2 - 0.2], 0.17]];
  const r = Math.min(0.19, Math.min(w, h) / 2 - 0.02);
  if (def.wind) return [[on(-w / 2 + r, h / 2 - r), r]];
  if (def.silo) return [[on(0, h / 2 - r - 0.03), r]];
  return [[on(w / 2 - r, h / 2 - r), r]];
}

/** A square plate with the picture of a lever on it. */
function paintPlate(ctx: Ctx, n: number, [x, y]: Vec, r: number, lit: boolean): void {
  const { color, path } = plateOf(n);
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.roundRect(-r, -r, 2 * r, 2 * r, r * 0.3);
  ctx.fillStyle = lit ? P.straw : COLORS.ink;
  ctx.fill();
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = Math.min(0.035, r * 0.2);
  ctx.stroke();
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  path(ctx, r * 0.62);
  ctx.strokeStyle = color;
  ctx.lineWidth = r * 0.38;
  ctx.stroke();
  ctx.restore();
}

/** Two blocks that grip a wheel. */
function paintBrake(ctx: Ctx, [x, y]: Vec): void {
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.roundRect(x + side * 0.33 - 0.07, y - 0.2, 0.14, 0.4, 0.04);
    ctx.fillStyle = L.iron;
    ctx.fill();
    ctx.strokeStyle = L.ironEdge;
    ctx.lineWidth = 0.035;
    ctx.stroke();
  }
}

/** How far a fan would blow if it was on, and which way: an empty outline, with arrowheads. */
function paintReach(ctx: Ctx, w: Wind): void {
  const n = w.from.length;
  ctx.save();
  ctx.translate((w.from[0][0] + w.from[n - 1][0]) / 2, (w.from[0][1] + w.from[n - 1][1]) / 2);
  ctx.rotate(Math.atan2(w.dir[1], w.dir[0]));
  ctx.beginPath();
  ctx.moveTo(0, w.width / 2);
  ctx.lineTo(w.reach, w.width / 2);
  ctx.moveTo(0, -w.width / 2);
  ctx.lineTo(w.reach, -w.width / 2);
  ctx.setLineDash([0.18, 0.2]);
  twice(ctx);
  ctx.setLineDash([]);
  ctx.beginPath();
  for (let x = 0.9; x < w.reach; x += 1.6) {
    ctx.moveTo(x - 0.14, 0.17);
    ctx.lineTo(x, 0);
    ctx.lineTo(x - 0.14, -0.17);
  }
  twice(ctx);
  ctx.restore();
}

function twice(ctx: Ctx): void {
  ctx.strokeStyle = 'rgba(64, 120, 158, 0.6)';
  ctx.lineWidth = 0.09;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 0.045;
  ctx.stroke();
}

function disc(ctx: Ctx, [x, y]: Vec, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
}

// ---------------------------------------------------------- pictures on the plates, as lines

function ring(ctx: Ctx, r: number): void {
  ctx.moveTo(0.85 * r, 0);
  ctx.arc(0, 0, 0.85 * r, 0, TAU);
}

function cross(ctx: Ctx, r: number): void {
  ctx.moveTo(-r, 0);
  ctx.lineTo(r, 0);
  ctx.moveTo(0, -r);
  ctx.lineTo(0, r);
}

function zigzag(ctx: Ctx, r: number): void {
  ctx.moveTo(-r, -0.55 * r);
  ctx.lineTo(-0.35 * r, 0.6 * r);
  ctx.lineTo(0.35 * r, -0.6 * r);
  ctx.lineTo(r, 0.55 * r);
}

function drop(ctx: Ctx, r: number): void {
  ctx.moveTo(-0.8 * r, 0.8 * r);
  ctx.lineTo(0.8 * r, 0.8 * r);
  ctx.lineTo(0, -0.85 * r);
  ctx.closePath();
}

// ------------------------------------------------------------------------ hints

/** In a hint: a ring around the lever to be flipped, and a badge with a handle that goes over. */
export function paintFlipHint(ctx: Ctx, [x, y]: Vec): void {
  const r = 0.8;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.setLineDash([0.22, 0.171]);
  strokeMark(ctx, 0.08);
  ctx.setLineDash([]);
  // On the side where there is room for it.
  const bx = x + (x > 8.6 ? -1 : 1) * r * 0.75;
  const by = y + r * 0.75;
  disc(ctx, [bx, by], 0.29);
  ctx.fillStyle = COLORS.goal;
  ctx.fill();
  ctx.strokeStyle = COLORS.ink;
  ctx.lineWidth = 0.06;
  ctx.stroke();
  ctx.beginPath();
  handle(ctx, bx, by - 0.12, 0.27);
  ctx.stroke();
  ctx.restore();
}

/** A handle on its foot, and the arrow over it that says where it goes. Only the path. */
function handle(ctx: Ctx, x: number, y: number, h: number): void {
  ctx.moveTo(x - h * 0.45, y);
  ctx.lineTo(x + h * 0.45, y);
  ctx.moveTo(x, y);
  ctx.lineTo(x - h * 0.55, y + h * 0.8);
  ctx.moveTo(x - h * 0.05, y + h);
  ctx.quadraticCurveTo(x + h * 0.5, y + h * 0.95, x + h * 0.65, y + h * 0.5);
  ctx.moveTo(x + h * 0.32, y + h * 0.6);
  ctx.lineTo(x + h * 0.65, y + h * 0.5);
  ctx.lineTo(x + h * 0.8, y + h * 0.8);
}

/** In the picture to share: where the player flipped a lever. Only the path. */
export function flipTrace(ctx: Ctx, [x, y]: Vec): void {
  ctx.moveTo(x + 0.65, y);
  ctx.arc(x, y, 0.65, 0, TAU);
}
