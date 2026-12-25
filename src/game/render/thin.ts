import { BURST_TIME, SPLIT_AT } from '../crates';
import type { Game, Pose } from '../engine';
import { nailOf } from '../snaps';
import type { PieceDef, Vec } from '../types';
import { P, TAU, trace } from './theme';

/**
 * Thin planks: dry, pale wood with cracks right across it, more of them the less it can take. That is what tells them from the
 * browner planks, which have none. What is left of one has a splintered end.
 */
const T = {
  wood: '#ecd0a0',
  edge: '#7a5128',
  grain: 'rgba(122, 81, 40, 0.4)',
  crack: '#4a2d17',
  raw: '#fff3d6',
};

type Ctx = CanvasRenderingContext2D;

const sizeOf = (def: PieceDef) => (def.shape.kind === 'box' ? def.shape : { w: 1, h: 0.15 });

/** Points along (x) and across it (y), whichever way it lies. */
function frame(def: PieceDef): { len: number; thick: number; at: (x: number, y: number) => Vec } {
  const { w, h } = sizeOf(def);
  return (def.half?.along ?? w >= h) ? { len: w, thick: h, at: (x, y) => [x, y] } : { len: h, thick: w, at: (x, y) => [y, x] };
}

/** Half a plank: splintered where it broke, and round where it hangs from its nail. All inside what collides. */
export function halfPath(ctx: Ctx, def: PieceDef): void {
  const { len, thick, at } = frame(def);
  const { broken = 1, hangs } = def.half ?? {};
  const tooth = Math.min(0.2, len * 0.3, thick * 1.1);
  const y = thick / 2;
  const splinters: Vec[] = [[0.25, -1], [1, -0.55], [0.15, -0.2], [0.75, 0.1], [0, 0.45], [0.55, 1]].map(([back, up]) => at(broken * (len / 2 - tooth * back), y * up));
  const round: Vec[] = [];
  const r = Math.min(thick, len) / 2;
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI / 2 - (i / 8) * Math.PI;
    round.push(at(-broken * (len / 2 - r + r * Math.cos(a)), r * Math.sin(a)));
  }
  ctx.beginPath();
  trace(ctx, [...splinters, ...(hangs ? round : [at((-broken * len) / 2, y), at((-broken * len) / 2, -y)])]);
}

/** Called with the outline as the current path. It fills, clips, adds detail, and returns the edge colour. */
export function paintThin(ctx: Ctx, def: PieceDef): string {
  const { len, thick, at } = frame(def);
  ctx.fillStyle = T.wood;
  ctx.fill();
  ctx.clip();
  ctx.lineCap = 'butt';
  const line = (pts: Vec[], color: string, width: number) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(...at(x, y)) : ctx.moveTo(...at(x, y))));
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  line([[-len / 2, thick * 0.16], [len * 0.1, thick * 0.16]], T.grain, 0.022);
  line([[-len * 0.2, -thick * 0.2], [len / 2, -thick * 0.2]], T.grain, 0.022);
  if (def.half) return T.edge;

  const every = Math.min(0.9, Math.max(0.35, (def.snaps ?? 5) * 0.09));
  const n = Math.max(1, Math.round(len / every) - 1);
  const s = Math.max(0.09, Math.min(0.2, thick));
  for (let i = 0; i < n; i++) {
    const x = (((i + 1) / (n + 1)) * 2 - 1) * (len / 2) + (i % 3 - 1) * 0.04;
    const lean = i % 2 ? -1 : 1;
    // One in the middle goes all the way, and those beside it only part of it, from either side by turns.
    const deep = i % 2 === Math.floor(n / 2) % 2 ? 1 : 0.62;
    const zig: Vec[] = [[-0.5, 1], [0.35, 0.3], [-0.3, -0.25], [0.5, -1]].map(([u, v]) => [x + u * s * 0.75 * lean, lean * (deep < 1 ? 1 - (1 - v) * deep : v) * thick * 0.52]);
    line(zig, T.raw, 0.085);
    line(zig, T.crack, 0.042);
  }
  // Bright nails, as on everything that is held by them.
  if (def.fixed) for (const end of [-1, 1]) paintNail(ctx, at(end * (len / 2 - Math.min(thick, len) / 2 - 0.02), 0), Math.min(0.06, thick * 0.34));
  return T.edge;
}

function paintNail(ctx: Ctx, [x, y]: Vec, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = P.nail;
  ctx.fill();
  ctx.strokeStyle = P.eye;
  ctx.lineWidth = 0.025;
  ctx.stroke();
}

/** The nail that a half hangs from, smaller than the bolt of a seesaw. */
export function paintHalfNail(ctx: Ctx, def: PieceDef): void {
  paintNail(ctx, nailOf(def), Math.min(0.075, frame(def).thick * 0.42));
}

/** Where a plank has been hit, but not hard enough yet: it gapes there. */
export function paintStrain(ctx: Ctx, game: Game, pose: Pose): void {
  for (const plank of game.crates?.crates ?? []) {
    if (plank.def.snaps === undefined || plank.brokenAt !== null || plank.worst < SPLIT_AT[0] || game.fires?.isBurnt(plank.body)) continue;
    const p = game.pose(game.pieces.find((q) => q.body === plank.body)!, pose);
    const { w, h } = sizeOf(plank.def);
    const { len, thick, at } = frame(plank.def);
    const [sx, sy] = plank.scar;
    const x = Math.max(-len / 2, Math.min(len / 2, w >= h ? sx : sy));
    const wide = plank.worst < SPLIT_AT[1] ? 0.05 : 0.1;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.a);
    ctx.beginPath();
    ctx.rect(-w / 2, -h / 2, w, h);
    ctx.clip();
    ctx.beginPath();
    trace(ctx, [[-wide * 1.6, 0.5], [0.02, 0.1], [-0.04, -0.12], [0.03, -0.5], [0.06, -0.12], [0.1, 0.1], [wide * 1.6, 0.5]].map(([u, v]) => at(x + u, (sideOf(plank.scar, w >= h) * v) * thick * 1.02)));
    ctx.fillStyle = T.crack;
    ctx.fill();
    ctx.strokeStyle = T.raw;
    ctx.lineWidth = 0.025;
    ctx.stroke();
    ctx.restore();
  }
}

/** Which of its long sides was hit. */
const sideOf = ([x, y]: Vec, along: boolean): number => ((along ? y : x) < 0 ? -1 : 1);

/** Splinters from the break. With `still`, for people who prefer reduced motion, they stay where they are and fade. */
export function paintSplinters(ctx: Ctx, game: Game, still: boolean): void {
  if (!game.crates) return;
  const { crates, time } = game.crates;
  for (const { def, body, brokenAt, scar, shove } of crates) {
    if (def.snaps === undefined || brokenAt === null) continue;
    const age = time - brokenAt;
    if (age >= BURST_TIME) continue;
    const t = still ? 0.05 : age;
    const { x, y } = body.getWorldPoint({ x: scar[0], y: scar[1] });
    ctx.save();
    ctx.globalAlpha = Math.min(1, (1 - age / BURST_TIME) * (still ? 1 : 2));
    for (let i = 0; i < 9; i++) {
      const a = 0.35 + (i / 8) * (Math.PI - 0.7);
      const speed = 1.6 + 1.5 * ((i * 0.37) % 1);
      ctx.save();
      ctx.translate(x + (Math.cos(a) * speed + shove[0]) * t, y + (Math.sin(a) * speed + shove[1]) * t - 5 * t * t);
      ctx.rotate(a + (i % 2 ? 9 : -9) * t);
      ctx.beginPath();
      trace(ctx, [[-0.13, -0.02], [0.02, -0.04], [0.14, 0.01], [0, 0.035]]);
      ctx.fillStyle = i % 3 ? T.wood : T.raw;
      ctx.fill();
      ctx.strokeStyle = T.edge;
      ctx.lineWidth = 0.02;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
}
