import { BURST_TIME, SPLIT_AT, isCrate, type Crate, type Crates } from '../crates';
import type { Game, Pose } from '../engine';
import type { PieceDef } from '../types';
import { paintTag } from './flame';
import { COLORS, P, SH, TAU } from './theme';

/** Crates: whole, split and in splinters. Weathered grey boards, so that they are neither hay, shelf nor plank. */
const C = {
  board: '#b9ab92',
  boardAlt: '#c9bda5',
  grain: 'rgba(74, 58, 43, 0.35)',
  gap: '#40301f',
  frame: '#ddd0b4',
  edge: '#3d2d1e',
  iron: '#75889a',
  ironLight: '#cbd8e2',
  raw: '#f3e2bd',
  dust: 'rgba(235, 222, 194, 0.75)',
};

type Ctx = CanvasRenderingContext2D;

/**
 * How tough a crate looks: 0 is open slats, 1 is boarded up with a brace, 2 has iron corners as well, and 3 is
 * bound with iron. The steps are knocks in m/s, like `breaks`.
 */
function gradeOf(breaks: number): 0 | 1 | 2 | 3 {
  return breaks < 6 ? 0 : breaks < 10 ? 1 : breaks < 14 ? 2 : 3;
}

const sizeOf = (def: PieceDef) => (def.shape.kind === 'box' ? def.shape : { w: 1, h: 1 });

/** Whole crates, and the damage to them. They can leave, so they are on the live layer even when fixed. */
export function paintCrates(ctx: Ctx, game: Game, pose: Pose): void {
  if (!game.crates) return;
  for (const pass of ['shadow', 'body'] as const) {
    for (const crate of game.crates.crates) {
      if (!isCrate(crate.def) || crate.brokenAt !== null || game.fires?.isBurnt(crate.body)) continue;
      const p = game.pose(game.pieces.find((q) => q.body === crate.body)!, pose);
      ctx.save();
      if (pass === 'shadow') ctx.translate(SH[0], SH[1]);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      if (pass === 'shadow') {
        const { w, h } = sizeOf(crate.def);
        ctx.fillStyle = COLORS.shadow;
        ctx.fillRect(-w / 2, -h / 2, w, h);
      } else {
        paintCrate(ctx, crate.def);
        paintDamage(ctx, crate);
        if (crate.def.burns) paintTag(ctx, crate.def);
      }
      ctx.restore();
    }
  }
}

function paintCrate(ctx: Ctx, def: PieceDef): void {
  const { w, h } = sizeOf(def);
  const grade = gradeOf(def.breaks ?? 0);
  const along = w >= h;
  const len = along ? w : h;
  const thick = along ? h : w;
  const f = Math.min(0.17, thick * 0.2);
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = C.gap;
  ctx.fill();
  ctx.clip();
  // Work in a frame where x runs along the crate, as its boards do.
  if (!along) ctx.rotate(Math.PI / 2);

  const boards = Math.max(2, Math.round((thick - 2 * f) / 0.24));
  const step = (thick - 2 * f) / boards;
  // The flimsiest kind is mostly air.
  const gap = grade === 0 ? step * 0.42 : 0.03;
  for (let i = 0; i < boards; i++) {
    const y = -thick / 2 + f + i * step + gap / 2;
    ctx.fillStyle = i % 2 ? C.boardAlt : C.board;
    ctx.fillRect(-len / 2, y, len, step - gap);
    ctx.fillStyle = C.grain;
    ctx.fillRect(-len / 2 + ((i * 0.37) % 0.5) * len, y + (step - gap) * 0.45, len * 0.4, 0.02);
  }

  // Dark wood is nailed down and pale wood is loose, as everywhere else on the board.
  const wood = def.fixed ? P.timber : C.frame;
  const line = def.fixed ? P.timberEdge : C.edge;
  const batten = (x0: number, y0: number, x1: number, y1: number, wide: number) => {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.strokeStyle = line;
    ctx.lineWidth = wide + 0.05;
    ctx.stroke();
    ctx.strokeStyle = wood;
    ctx.lineWidth = wide;
    ctx.stroke();
  };
  // Long crates are built out of several bays.
  const bays = Math.max(1, Math.round(len / (1.6 * thick)));
  const bay = len / bays;
  const top = thick / 2 - f / 2;
  // Under iron bands there is no telling a brace from the boards.
  if (grade === 1 || grade === 2) {
    for (let i = 0; i < bays; i++) {
      const x = -len / 2 + i * bay;
      const up = i % 2 ? -1 : 1;
      batten(x + f / 2, -up * top, x + bay - f / 2, up * top, f * 0.8);
    }
  }
  for (let i = 1; i < bays; i++) batten(-len / 2 + i * bay, -top, -len / 2 + i * bay, top, f);
  batten(-len / 2, top, len / 2, top, f);
  batten(-len / 2, -top, len / 2, -top, f);
  const end = len / 2 - f / 2;
  batten(-end, -thick / 2, -end, thick / 2, f);
  batten(end, -thick / 2, end, thick / 2, f);

  if (grade > 1) paintIron(ctx, len, thick, f, bays, grade === 3);

  // Bright nail heads hold it to the board; on a loose one there are only the small dark ones that hold it together.
  const r = def.fixed ? Math.min(0.055, f * 0.34) : Math.min(0.025, f * 0.18);
  ctx.fillStyle = def.fixed ? P.nail : C.edge;
  for (const x of [-end, end]) {
    for (const y of [-top, top]) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.strokeStyle = C.edge;
  ctx.lineWidth = 0.05;
  ctx.lineJoin = 'miter';
  ctx.strokeRect(-w / 2 + 0.02, -h / 2 + 0.02, w - 0.04, h - 0.04);
}

/** Iron over the corners, and for the toughest, bands right round with rivets in them. */
function paintIron(ctx: Ctx, len: number, thick: number, f: number, bays: number, bands: boolean): void {
  const plate = (x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = C.edge;
    ctx.fillRect(x - 0.02, y - 0.02, w + 0.04, h + 0.04);
    ctx.fillStyle = C.iron;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = C.ironLight;
    ctx.fillRect(x, y + h - 0.025, w, 0.025);
    ctx.fillRect(x, y, 0.025, h);
  };
  if (bands) {
    const wide = f * 1.15;
    for (let i = 0; i < bays; i++) {
      for (const at of bays > 1 ? [0.5] : [0.3, 0.7]) {
        const x = -len / 2 + (i + at) * (len / bays);
        plate(x - wide / 2, -thick / 2, wide, thick);
        ctx.fillStyle = C.ironLight;
        for (const y of [-0.36, -0.12, 0.12, 0.36]) {
          ctx.beginPath();
          ctx.arc(x, y * thick, wide * 0.22, 0, TAU);
          ctx.fill();
        }
      }
    }
  }
  const leg = Math.min(thick * 0.36, f * 2.3);
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const x = sx < 0 ? -len / 2 : len / 2;
      const y = sy < 0 ? -thick / 2 : thick / 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (const [dx, dy] of [[leg, 0], [leg, f], [f, f], [f, leg], [0, leg]]) ctx.lineTo(x - sx * dx, y - sy * dy);
      ctx.closePath();
      ctx.fillStyle = C.iron;
      ctx.fill();
      ctx.strokeStyle = C.edge;
      ctx.lineWidth = 0.035;
      ctx.stroke();
    }
  }
}

/** A split board where it was hit, and a hole if the blow came close to breaking it. The crate's frame is current. */
function paintDamage(ctx: Ctx, { def, worst, scar }: Crate): void {
  if (worst < SPLIT_AT[0]) return;
  const { w, h } = sizeOf(def);
  const s = Math.max(0.8, Math.min(w, h));
  ctx.save();
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
  ctx.clip();
  // Cracks run inwards from the side that was hit.
  ctx.translate(...scar);
  ctx.rotate(Math.atan2(-scar[1] / h, -scar[0] / w));
  ctx.scale(s, s);
  ctx.lineJoin = 'miter';
  ctx.lineCap = 'butt';
  const run = (pts: number[][]) => pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  const crack = () => {
    ctx.beginPath();
    run([[-0.05, 0], [0.12, 0.07], [0.2, -0.06], [0.36, 0.05], [0.46, -0.03]]);
    run([[0.12, 0.07], [0.22, 0.2]]);
    if (worst < SPLIT_AT[1]) return;
    run([[0.46, -0.03], [0.6, 0.09], [0.72, -0.05], [0.9, 0.04]]);
    run([[0.2, -0.06], [0.3, -0.24], [0.44, -0.27], [0.5, -0.42]]);
    run([[0.36, 0.05], [0.48, 0.24], [0.62, 0.28]]);
  };
  // Fresh wood shows pale along the split.
  crack();
  ctx.strokeStyle = C.raw;
  ctx.lineWidth = 0.12;
  ctx.stroke();
  crack();
  ctx.strokeStyle = C.edge;
  ctx.lineWidth = 0.055;
  ctx.stroke();
  if (worst >= SPLIT_AT[1]) {
    ctx.beginPath();
    run([[-0.1, -0.2], [0.06, -0.17], [0.1, -0.05], [0.24, 0], [0.1, 0.06], [0.08, 0.19], [-0.1, 0.16]]);
    ctx.closePath();
    ctx.fillStyle = C.gap;
    ctx.fill();
    ctx.strokeStyle = C.raw;
    ctx.lineWidth = 0.035;
    ctx.stroke();
  }
  ctx.restore();
}

/** The same scatter every time, without keeping a list of splinters anywhere. */
const chance = (i: number, k: number): number => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * What is left of a crate for a moment: boards and splinters thrown out the way it was hit. With `still`,
 * for people who prefer reduced motion, they lie where they are and fade.
 */
export function paintBursts(ctx: Ctx, { crates, time }: Crates, still: boolean): void {
  for (const crate of crates) {
    if (!isCrate(crate.def) || crate.brokenAt === null) continue;
    const age = time - crate.brokenAt;
    if (age >= BURST_TIME) continue;
    const t = still ? 0.07 : age;
    const fade = Math.min(1, (1 - age / BURST_TIME) * (still ? 1 : 2.2));
    const { w, h } = sizeOf(crate.def);
    const { x, y } = crate.body.getPosition();
    const [sx, sy] = crate.shove;
    const grade = gradeOf(crate.limit);
    ctx.save();
    ctx.translate(x, y);
    // A puff of dust behind it all.
    if (!still && t < 0.45) {
      ctx.globalAlpha = 1 - t / 0.45;
      ctx.fillStyle = C.dust;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + 0.4;
        const out = 0.35 + 1.3 * t;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * w * out, Math.sin(a) * h * out, 0.16 + 0.55 * t, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = fade;
    const lean = crate.body.getAngle();
    const n = Math.min(26, Math.round(12 + 7 * w * h));
    for (let i = 0; i < n; i++) {
      const u = (chance(i, 1) - 0.5) * w * 0.9;
      const v = (chance(i, 2) - 0.5) * h * 0.9;
      const px = u * Math.cos(lean) - v * Math.sin(lean);
      const py = u * Math.sin(lean) + v * Math.cos(lean);
      const d = Math.hypot(px, py) || 1;
      const speed = 1.6 + 3 * chance(i, 3);
      const vx = (px / d) * speed + sx * 2.5;
      const vy = (py / d) * speed + sy * 2.5 + 1.2;
      // Boards first, then slivers, and scraps of iron off the ones that had any.
      const board = i < n / 3;
      const iron = grade > 1 && i % 6 === 5;
      const long = (board ? 0.34 + 0.24 * chance(i, 4) : 0.14 + 0.16 * chance(i, 4)) * Math.min(1.3, 0.5 + Math.min(w, h) * 0.6);
      const wide = board ? 0.13 : 0.06;
      ctx.save();
      ctx.translate(px + vx * t, py + vy * t - 5 * t * t);
      ctx.rotate(lean + (i % 3 ? 0 : Math.PI / 2) + (chance(i, 5) - 0.5) * (still ? 0.9 : 22 * t));
      ctx.beginPath();
      ctx.moveTo(-long / 2, -wide / 2);
      ctx.lineTo(long / 2, -wide / 2);
      ctx.lineTo(long / 2 - wide * 0.8, 0);
      ctx.lineTo(long / 2 + wide * 0.3, wide / 2);
      ctx.lineTo(-long / 2 - wide * 0.4, wide / 2);
      ctx.lineTo(-long / 2 + wide * 0.5, 0);
      ctx.closePath();
      ctx.fillStyle = iron ? C.iron : board ? (crate.def.fixed && i % 3 === 0 ? P.timber : C.board) : C.raw;
      ctx.fill();
      ctx.strokeStyle = C.edge;
      ctx.lineWidth = 0.03;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
}
