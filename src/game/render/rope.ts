import type { Game, Pose } from '../engine';
import type { Rope } from '../rope';
import { STROKE_W } from '../stroke';
import type { InkChoice, Vec } from '../types';
import { paintElastic } from './elastic';
import { COLORS, INK_INSET, INK_LOOKS } from './theme';

/** Size of a knot, a little wider than the rope. */
const KNOT_R = 0.17;
/** Distance between the strands of the twist, and how far each one leans. */
const TWIST = 0.13;
const LEAN = 0.05;

const { edge, fill, shine } = INK_LOOKS.rope;

/** Where the bends of a rope are this frame. Only good until the next call. */
const nodes: Vec[] = [];

function follow(game: Game, { links }: Rope, pose: Pose): Vec[] {
  nodes.length = 0;
  const put = ([x, y]: Vec) => {
    const c = Math.cos(pose.a);
    const s = Math.sin(pose.a);
    nodes.push([pose.x + x * c - y * s, pose.y + x * s + y * c]);
  };
  for (const l of links) {
    game.pose(l, pose);
    put(l.a);
  }
  put(links[links.length - 1].b);
  return nodes;
}

/** With a `shadow` offset, only the shadow. A rope is never the same shape twice, so unlike other ink it has no sprite. It has few enough points to stroke. */
export function paintRope(ctx: CanvasRenderingContext2D, game: Game, rope: Rope, pose: Pose, shadow?: Vec): void {
  if (rope.band) {
    for (const at of paintElastic(ctx, game, rope, pose, shadow)) if (at) paintKnot(ctx, at, INK_LOOKS.elastic);
    return;
  }
  const pts = follow(game, rope, pose);
  const last = pts.length - 1;
  const knots = [rope.ties[0]?.body.isActive() && pts[0], rope.ties[1]?.body.isActive() && pts[last]];
  if (shadow) {
    ctx.save();
    ctx.translate(...shadow);
    curve(ctx, pts);
    line(ctx, COLORS.shadow, STROKE_W);
    ctx.restore();
    return;
  }
  curve(ctx, pts);
  line(ctx, edge, STROKE_W);
  line(ctx, fill, STROKE_W - INK_INSET);
  strands(ctx, pts);
  for (const at of knots) if (at) paintKnot(ctx, at);
}

/** Through the middle of every link, bending at the joints: smoother than the chain it stands for. */
function curve(ctx: CanvasRenderingContext2D, pts: Vec[]): void {
  const last = pts.length - 1;
  ctx.beginPath();
  ctx.moveTo(...pts[0]);
  for (let i = 1; i < last; i++) {
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  }
  ctx.lineTo(...pts[last]);
}

function line(ctx: CanvasRenderingContext2D, color: string, width: number): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** Short slanting strokes all the way along, which is what tells rope from any other line. */
function strands(ctx: CanvasRenderingContext2D, pts: Vec[]): void {
  const half = STROKE_W / 2 - INK_INSET * 0.6;
  ctx.beginPath();
  let due = TWIST / 2;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1];
    const d = Math.hypot(pts[i][0] - ax, pts[i][1] - ay) || 1;
    const ux = (pts[i][0] - ax) / d;
    const uy = (pts[i][1] - ay) / d;
    for (; due < d; due += TWIST) {
      const x = ax + ux * due;
      const y = ay + uy * due;
      ctx.moveTo(x - ux * LEAN - uy * half, y - uy * LEAN + ux * half);
      ctx.lineTo(x + ux * LEAN + uy * half, y + uy * LEAN - ux * half);
    }
    due -= d;
  }
  line(ctx, shine!.color, 0.035);
}

/** A knot: a lump of rope with a turn round it. */
function paintKnot(ctx: CanvasRenderingContext2D, [x, y]: Vec, { edge, fill } = INK_LOOKS.rope): void {
  ctx.beginPath();
  ctx.arc(x, y, KNOT_R, 0, Math.PI * 2);
  ctx.fillStyle = edge;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, KNOT_R - 0.04, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 0.08, y - 0.06);
  ctx.quadraticCurveTo(x - 0.01, y + 0.04, x + 0.06, y + 0.09);
  ctx.moveTo(x - 0.03, y - 0.1);
  ctx.quadraticCurveTo(x + 0.03, y - 0.02, x + 0.1, y + 0.03);
  line(ctx, edge, 0.04);
}

/** Where the rope being drawn would be tied on if it ended here. Says so before the finger lifts. */
export function paintWetKnots(ctx: CanvasRenderingContext2D, stroke: Vec[], knots: [Vec | null, Vec | null], ink: InkChoice = 'rope'): void {
  const look = ink === 'elastic' ? INK_LOOKS.elastic : INK_LOOKS.rope;
  knots.forEach((at, i) => {
    if (!at) return;
    // The start may have moved along with what it is tied to since the rest was painted.
    const end = i ? stroke[stroke.length - 1] : (stroke[1] ?? stroke[0]);
    ctx.beginPath();
    ctx.moveTo(...end);
    ctx.lineTo(...at);
    line(ctx, look.edge, STROKE_W);
    line(ctx, look.fill, STROKE_W - INK_INSET);
    paintKnot(ctx, at, look);
    ctx.beginPath();
    ctx.arc(at[0], at[1], KNOT_R + 0.13, 0, Math.PI * 2);
    line(ctx, COLORS.inkEdge, 0.1);
    line(ctx, COLORS.mark, 0.055);
  });
}
