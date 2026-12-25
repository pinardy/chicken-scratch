import { cartPlan, type CartPlan, type Wheel } from '../carts';
import type { Game, Pose } from '../engine';
import type { PieceDef, Vec } from '../types';
import { paintTag } from './flame';
import { COLORS, P, SH, TAU } from './theme';

/**
 * The hen house on wheels, seen with its front taken off: whoever is inside stands between the back wall and a low
 * rail. All that is solid of it has a dark edge.
 */
const C = {
  back: '#8c4a3a',
  backDark: '#74392c',
  window: '#f3cf7c',
  boards: P.barn,
  boardLine: '#8a2a20',
  edge: '#4a1a12',
  trim: P.cream,
  shingle: '#6d4a35',
  shingleLight: '#8d6347',
  tyre: P.timber,
  spokes: P.wood,
  hub: P.nail,
};

type Ctx = CanvasRenderingContext2D;

function trace(ctx: Ctx, pts: Vec[]): void {
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

/** Everything solid, as one path. Its parts overlap, so it is for filling and not for outlines. */
export function cartPath(ctx: Ctx, def: PieceDef): void {
  if (def.shape.kind !== 'cart') return;
  const { parts, axles, r } = cartPlan(def.shape);
  for (const pts of parts) trace(ctx, pts);
  for (const [x, y] of axles) {
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, TAU);
  }
}

/** Do something in the frame of every house that is still there. */
function each(ctx: Ctx, game: Game, pose: Pose, paint: (def: PieceDef, plan: CartPlan, wheels: Wheel[]) => void, off: Vec = [0, 0]): void {
  for (const { def, body, wheels } of game.carts?.carts ?? []) {
    if (def.shape.kind !== 'cart' || game.fires?.isBurnt(body)) continue;
    const p = game.pose(game.pieces.find((q) => q.body === body)!, pose);
    ctx.save();
    ctx.translate(p.x + off[0], p.y + off[1]);
    ctx.rotate(p.a);
    paint(def, cartPlan(def.shape), wheels);
    ctx.restore();
  }
}

/** What is behind whoever is inside: the shadow and the back wall. */
export function paintCartBacks(ctx: Ctx, game: Game, pose: Pose): void {
  if (!game.carts) return;
  each(
    ctx,
    game,
    pose,
    (def) => {
      ctx.beginPath();
      cartPath(ctx, def);
      ctx.fillStyle = COLORS.shadow;
      ctx.fill();
    },
    SH,
  );
  each(ctx, game, pose, (_def, { room }) => {
    const [x0, y0] = [room.x - room.w / 2, room.y - room.h / 2];
    // A bit lower than the walls, so that it is plain to see that the house is open at the top.
    const h = room.h * 0.86;
    ctx.fillStyle = C.back;
    ctx.fillRect(x0 - 0.02, y0, room.w + 0.04, h);
    ctx.beginPath();
    const n = Math.max(3, Math.round(room.w / 0.26));
    for (let i = 1; i < n; i++) {
      ctx.moveTo(x0 + (i * room.w) / n, y0);
      ctx.lineTo(x0 + (i * room.w) / n, y0 + h);
    }
    ctx.moveTo(x0, y0 + h);
    ctx.lineTo(x0 + room.w, y0 + h);
    ctx.strokeStyle = C.backDark;
    ctx.lineWidth = 0.03;
    ctx.stroke();
    // A round window, with the lamp on inside.
    const r = Math.min(0.17, h * 0.22);
    ctx.beginPath();
    ctx.arc(room.x, y0 + h * 0.6, r, 0, TAU);
    ctx.fillStyle = C.window;
    ctx.fill();
    ctx.moveTo(room.x - r, y0 + h * 0.6);
    ctx.lineTo(room.x + r, y0 + h * 0.6);
    ctx.moveTo(room.x, y0 + h * 0.6 - r);
    ctx.lineTo(room.x, y0 + h * 0.6 + r);
    ctx.stroke();
  });
}

/** The house itself, in front of whoever is inside. */
export function paintCarts(ctx: Ctx, game: Game, pose: Pose): void {
  if (!game.carts) return;
  const { alpha } = game;
  each(ctx, game, pose, (def, plan, wheels) => {
    paintRail(ctx, plan);
    paintHouse(ctx, plan);
    for (const w of wheels) paintWheel(ctx, w.at, plan.r, w.prev + (w.turn - w.prev) * alpha);
    if (def.burns) paintTag(ctx, def);
  });
}

/** A low picket rail along the front. It is only paint: it hides no more than a hen's feet. */
function paintRail(ctx: Ctx, { room }: CartPlan): void {
  const [x0, y0] = [room.x - room.w / 2, room.y - room.h / 2];
  const h = Math.min(0.2, room.h * 0.22);
  const n = Math.max(3, Math.round(room.w / 0.24));
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const x = x0 + ((i + 0.5) * room.w) / n;
    trace(ctx, [[x - 0.045, y0], [x + 0.045, y0], [x + 0.045, y0 + h * 0.75], [x, y0 + h], [x - 0.045, y0 + h * 0.75]]);
  }
  ctx.fillStyle = C.trim;
  ctx.fill();
  ctx.strokeStyle = C.edge;
  ctx.lineWidth = 0.018;
  ctx.stroke();
}

function paintHouse(ctx: Ctx, { parts }: CartPlan): void {
  const [bed, left, right, ...eaves] = parts;
  ctx.lineJoin = 'round';
  // The edge first and the colour over it, so that parts that belong together don't have a line between them.
  ctx.beginPath();
  for (const pts of [bed, left, right]) trace(ctx, pts);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = C.boards;
  ctx.fill();
  const [[x0, y0], , [x1, y1]] = bed;
  ctx.beginPath();
  const n = Math.max(1, Math.round((y1 - y0) / 0.13));
  for (let i = 1; i < n; i++) {
    const y = y0 + ((y1 - y0) * i) / n;
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
  }
  for (const [[a, b], , [c, d]] of [left, right]) {
    const rows = Math.max(2, Math.round((d - b) / 0.16));
    for (let i = 1; i < rows; i++) {
      ctx.moveTo(a, b + ((d - b) * i) / rows);
      ctx.lineTo(c, b + ((d - b) * i) / rows);
    }
  }
  ctx.strokeStyle = C.boardLine;
  ctx.lineWidth = 0.025;
  ctx.stroke();
  // The sill that everybody stands on.
  ctx.fillStyle = C.trim;
  ctx.fillRect(x0, y1 - 0.055, x1 - x0, 0.055);
  ctx.restore();
  // Once round the outside of the lot: up one wall, down its inside, along the floor and the same again.
  ctx.beginPath();
  trace(ctx, [bed[0], bed[1], right[2], right[3], right[0], left[1], left[2], left[3]]);
  ctx.strokeStyle = C.edge;
  ctx.lineWidth = 0.045;
  ctx.stroke();
  for (const pts of eaves) paintEaves(ctx, pts);
}

/** A little roof on top of each wall, with a row of shingles. */
function paintEaves(ctx: Ctx, pts: Vec[]): void {
  ctx.beginPath();
  trace(ctx, pts);
  ctx.save();
  ctx.fillStyle = C.shingle;
  ctx.fill();
  ctx.clip();
  const xs = pts.map((p) => p[0]);
  const [x0, x1, y0] = [Math.min(...xs), Math.max(...xs), Math.min(...pts.map((p) => p[1]))];
  ctx.beginPath();
  const n = 3;
  for (let i = 0; i < n; i++) {
    const x = x0 + ((i + 0.5) * (x1 - x0)) / n;
    ctx.moveTo(x + 0.03, y0 + 0.045);
    ctx.arc(x, y0 + 0.045, 0.03, 0, Math.PI, true);
    ctx.lineTo(x - 0.03, y0 + 0.2);
    ctx.lineTo(x + 0.03, y0 + 0.2);
    ctx.closePath();
  }
  ctx.fillStyle = C.shingleLight;
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  trace(ctx, pts);
  ctx.strokeStyle = C.edge;
  ctx.lineWidth = 0.04;
  ctx.stroke();
}

function paintWheel(ctx: Ctx, [x, y]: Vec, r: number, turn: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.lineCap = 'butt';
  const rim = r * 0.26;
  const disc = (at: number, fill: string) => {
    ctx.beginPath();
    ctx.arc(0, 0, at, 0, TAU);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  disc(r, C.tyre);
  disc(r - rim, C.back);
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI;
    ctx.moveTo(Math.cos(a) * (r - rim * 0.8), Math.sin(a) * (r - rim * 0.8));
    ctx.lineTo(-Math.cos(a) * (r - rim * 0.8), -Math.sin(a) * (r - rim * 0.8));
  }
  ctx.strokeStyle = C.spokes;
  ctx.lineWidth = r * 0.2;
  ctx.stroke();
  // One spoke is painted white, so that the eye can follow it round.
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, r - rim * 0.8);
  ctx.strokeStyle = C.trim;
  ctx.stroke();
  disc(r * 0.24, C.edge);
  disc(r * 0.15, C.hub);
  ctx.beginPath();
  ctx.arc(0, 0, r - rim / 2, 0, TAU);
  ctx.strokeStyle = C.spokes;
  ctx.lineWidth = rim * 0.35;
  ctx.stroke();
  ctx.restore();
}
