import { pigParts } from '../animals';
import type { Game, Pose } from '../engine';
import { TURN, type Pig } from '../pig';
import type { Vec } from '../types';
import { COLORS, P, SH, TAU, strokeMark, trace } from './theme';

/**
 * The pig, painted in a frame of its own, one unit long and facing right, on the outline that he collides with (animals.ts).
 * Pink all over, with a flat snout and drooping ears, a curl for a tail and a hollow back. His legs go by how far he has walked.
 */
const C = {
  skin: '#f4a9ad',
  light: '#fbcdcd',
  far: '#c97680',
  edge: '#8a3d49',
  snout: '#ea7f8b',
  hoof: '#5c3038',
  mud: '#9a6a47',
};
type Ctx = CanvasRenderingContext2D;

const [, , REAR, FRONT, HEAD, EAR, SNOUT] = pigParts(1, 1);
/** Where the legs begin: near and far, hind and front, with where they are in his step. */
const LEGS = [
  { x: -0.12, far: true, at: 0.5 },
  { x: 0.25, far: true, at: 0 },
  { x: -0.25, far: false, at: 0 },
  { x: 0.12, far: false, at: 0.5 },
];
/** Steps to a length of him. */
const STEPS = 2.6;
const STEP = 0.07;
const SOLE = -0.3;
/** What his head turns about when he eats. */
const NECK: Vec = [0.24, 0.04];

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

/** `still` is for people who prefer less motion: he glides, and his head goes down once for each bite. */
export function paintPigs(ctx: Ctx, game: Game, still: boolean, pose: Pose): void {
  for (const pass of ['shadow', 'body'] as const) {
    for (const p of game.pigs?.pigs ?? []) {
      const at = game.pose(game.pieces.find((q) => q.body === p.body)!, pose);
      ctx.save();
      if (pass === 'shadow') ctx.translate(SH[0], SH[1]);
      ctx.translate(at.x, at.y);
      ctx.rotate(at.a);
      // While he turns he is seen from the front for a moment.
      const round = p.turning && !still ? Math.max(0.35, (2 * p.turning) / TURN - 1) : 1;
      ctx.scale(p.dir * p.w * round, p.w);
      ctx.lineJoin = ctx.lineCap = 'round';
      paintPig(ctx, p, still, pass === 'shadow');
      ctx.restore();
    }
  }
}

function paintPig(ctx: Ctx, p: Pig, still: boolean, shadow: boolean): void {
  const thin = 0.05 / p.w;
  const stride = still ? 0 : Math.min(1, p.pace / 0.3);
  const legs = LEGS.map(({ x, far, at }) => {
    const t = ((p.walked / p.w) * STEPS + at) * TAU;
    return { far, top: x, foot: x + stride * STEP * Math.cos(t), lift: stride * 0.045 * Math.max(0, -Math.sin(t)) };
  });
  const leg = ({ top, foot, lift }: (typeof legs)[number]): Vec[] => [[top - 0.075, -0.12], [foot - 0.052, SOLE + lift], [foot + 0.052, SOLE + lift], [top + 0.075, -0.12]];
  const eats = p.biting || p.chewing;
  const nod = eats ? -0.1 - (still ? 0.08 : 0.1 * (0.5 + 0.5 * Math.sin((p.biting || p.chewing) * 26))) : 0;
  const head = (paint: () => void) => {
    ctx.save();
    ctx.translate(...NECK);
    ctx.rotate(nod);
    ctx.translate(-NECK[0], -NECK[1]);
    paint();
    ctx.restore();
  };
  if (shadow) {
    fill(ctx, [...legs.map(leg), REAR, FRONT], COLORS.shadow);
    return head(() => fill(ctx, [HEAD, EAR, SNOUT], COLORS.shadow));
  }
  for (const l of legs.filter((q) => q.far)) {
    fill(ctx, [leg(l)], C.far, C.edge, thin);
    hoof(ctx, l);
  }
  // The curl.
  const curl = (width: number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(-0.36, 0.05);
    ctx.bezierCurveTo(-0.46, 0.02, -0.5, 0.1, -0.45, 0.13);
    ctx.bezierCurveTo(-0.4, 0.15, -0.39, 0.07, -0.47, 0.055);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  curl(0.062, C.edge);
  curl(0.03, C.skin);
  const near = legs.filter((q) => !q.far);
  fill(ctx, [REAR, FRONT, ...near.map(leg)], C.skin, C.edge, thin);
  for (const l of near) hoof(ctx, l);
  ctx.save();
  ctx.beginPath();
  trace(ctx, REAR);
  trace(ctx, FRONT);
  ctx.clip();
  oval(ctx, -0.02, -0.17, 0.3, 0.07, C.light);
  // He has been lying in something.
  oval(ctx, -0.33, 0.13, 0.11, 0.075, C.mud, -0.5);
  oval(ctx, -0.21, 0.02, 0.035, 0.028, C.mud);
  oval(ctx, -0.27, -0.04, 0.02, 0.018, C.mud);
  ctx.restore();
  // Where the near legs go up into him.
  line(ctx, [[-0.33, -0.1], [-0.315, -0.02], [-0.25, 0.02]], C.edge, 0.016);
  line(ctx, [[0.04, -0.1], [0.055, -0.03]], C.edge, 0.016);
  head(() => {
    fill(ctx, [HEAD, SNOUT, EAR], C.skin, C.edge, thin);
    oval(ctx, 0.31, 0, 0.05, 0.035, C.light);
    // The flat of his snout, seen a bit from the side.
    fill(ctx, [SNOUT], C.snout);
    line(ctx, [SNOUT[0], SNOUT[5]], C.edge, 0.014);
    for (const y of [0.025, -0.035]) oval(ctx, 0.468, y, 0.012, 0.018, C.edge);
    line(ctx, [[0.4, -0.055], [0.345, -0.06], [0.32, -0.035]], C.edge, 0.016);
    // The ear flops forward.
    fill(ctx, [[[0.27, 0.19], [0.3, 0.27], [0.41, 0.3], [0.435, 0.2], [0.37, 0.145]]], C.snout, C.edge, 0.014);
    if (eats) line(ctx, [[0.34, 0.1], [0.36, 0.112], [0.385, 0.1]], P.eye, 0.018);
    else {
      oval(ctx, 0.365, 0.105, 0.024, 0.028, P.eye);
      oval(ctx, 0.372, 0.114, 0.008, 0.009, '#fff');
    }
  });
}

function hoof(ctx: Ctx, { foot, lift }: { foot: number; lift: number }): void {
  fill(ctx, [[[foot - 0.055, SOLE + lift], [foot - 0.06, SOLE + lift + 0.05], [foot + 0.06, SOLE + lift + 0.05], [foot + 0.055, SOLE + lift]]], C.hoof);
}

/** Before anything moves: as far as he could walk now, with an arrow at the corn, or a bar where he would have to stop. */
export function paintPigPlans(ctx: Ctx, game: Game): void {
  // Not on the sheet with the pictures of all pieces, which has no goal.
  if (!game.level.win.length) return;
  for (const p of game.pigs?.pigs ?? []) {
    const plan = game.pigs!.plan(p);
    if (!plan) continue;
    const { from, to, able } = plan;
    const dir = Math.sign(to - from);
    const y = p.body.getPosition().y;
    ctx.save();
    ctx.setLineDash([0.02, 0.2]);
    ctx.beginPath();
    ctx.moveTo(from + dir * 0.18, y);
    ctx.lineTo(to - dir * 0.08, y);
    strokeMark(ctx, 0.05, 'ink');
    ctx.setLineDash([]);
    ctx.beginPath();
    if (able) {
      ctx.moveTo(to - dir * 0.16, y + 0.15);
      ctx.lineTo(to, y);
      ctx.lineTo(to - dir * 0.16, y - 0.15);
    } else {
      ctx.moveTo(to, y + 0.2);
      ctx.lineTo(to, y - 0.2);
    }
    strokeMark(ctx, 0.05, 'ink');
    ctx.restore();
  }
}
