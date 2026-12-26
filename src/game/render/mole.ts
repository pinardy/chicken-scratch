import type { Game, Pose } from '../engine';
import { hollowOf, moleDots, moundParts, type Mole } from '../mole';
import type { Vec } from '../types';
import { COLORS, P, SH, TAU, trace } from './theme';

/**
 * The mole and his mound. The earth is on exactly the outline that things collide with (mole.ts); the mole comes out of the
 * hollow on top of it, behind whatever lies there. The dial on the front runs down to the moment itself, which also works
 * without any movement.
 */
const M = {
  earth: '#8d5a35',
  dark: '#6b4024',
  edge: '#3d2314',
  light: '#b27a4c',
  hole: '#351d10',
  grass: '#6f9a3d',
  fur: '#4b4658',
  furEdge: '#211d2b',
  furLight: '#6c667e',
  pink: '#f49a9f',
  pinkEdge: '#8f3f4a',
  dial: '#fffaf0',
  left: '#f0c24f',
  soon: '#e0432c',
};
type Ctx = CanvasRenderingContext2D;

const sizeOf = ({ def: { shape } }: Mole) => (shape.kind === 'box' ? shape : { w: 1.4, h: 0.5 });
/** A steady 0..1 for clod i, without any state. */
const chance = (i: number, k: number) => {
  const v = Math.sin(i * 57.3 + k * 191.9) * 15731.743;
  return v - Math.floor(v);
};

function disc(ctx: Ctx, x: number, y: number, r: number, fill: string, edge?: string, width = 0.03): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = width * 2;
    ctx.stroke();
  }
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Ahead of the pieces, so that he comes up behind what lies on him. `still` is for people who prefer less motion. */
export function paintMoles(ctx: Ctx, game: Game, still: boolean, pose: Pose): void {
  const all = game.moles;
  if (!all) return;
  for (const pass of ['shadow', 'body'] as const) {
    for (const m of all.moles) {
      const p = game.pose(game.pieces.find((q) => q.body === m.body)!, pose);
      const { out, signs } = all.pose(m);
      const bump = m.bumped && m.since < 14 ? 1 - m.since / 14 : 0;
      const shake = still || game.status !== 'running' ? 0 : (signs * 0.022 + bump * 0.03) * Math.sin((m.age + m.since) * 2.1);
      ctx.save();
      if (pass === 'shadow') ctx.translate(SH[0], SH[1]);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      const { w, h } = sizeOf(m);
      const away = all.isAway(m) && game.status !== 'ready';
      if (!away) paintMole(ctx, w, h, still ? Math.round(out) : out, signs, pass === 'shadow');
      ctx.translate(shake, 0);
      paintMound(ctx, m, pass === 'shadow');
      if (pass === 'body') {
        if (signs && !still) paintClods(ctx, w, h, signs, m.age);
        const { left, of } = all.wait(m);
        ctx.translate(0, -0.2 * h);
        ctx.rotate(-p.a);
        paintDial(ctx, Math.max(0.12, Math.min(0.22, 0.28 * h, 0.17 * w)), away ? 0 : left / of, signs > 0);
      }
      ctx.restore();
    }
  }
}

function paintMound(ctx: Ctx, m: Mole, shadow: boolean): void {
  const { w, h } = sizeOf(m);
  const parts = moundParts(m.def);
  ctx.beginPath();
  for (const part of parts) trace(ctx, part);
  if (shadow) {
    ctx.fillStyle = COLORS.shadow;
    ctx.fill();
    return;
  }
  ctx.lineJoin = 'round';
  ctx.strokeStyle = M.edge;
  ctx.lineWidth = 0.09;
  ctx.stroke();
  ctx.fillStyle = M.earth;
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Darker towards the bottom, in heaps.
  ctx.beginPath();
  const heaps = Math.max(3, Math.round(w / 0.35));
  for (let i = 0; i <= heaps; i++) {
    const x = -w / 2 + (i / heaps) * w;
    ctx.moveTo(x, -h / 2);
    ctx.arc(x, -h / 2, (0.62 * w) / heaps + 0.05 * chance(i, 1), 0, TAU);
  }
  ctx.fillStyle = M.dark;
  ctx.fill();
  for (let i = 0; i < 3 * heaps; i++) disc(ctx, (chance(i, 2) - 0.5) * w, (chance(i, 3) - 0.5) * h, 0.025 + 0.025 * chance(i, 4), i % 3 ? M.light : M.edge);
  // The hole, seen a little from above, with loose earth round it.
  const { rim, top, dip } = hollowOf(m.def);
  ctx.beginPath();
  ctx.ellipse(0, top, 0.86 * rim, Math.max(0.12, 1.5 * (top - dip)), 0, 0, TAU);
  ctx.fillStyle = M.hole;
  ctx.fill();
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * (1 + i / 8);
    disc(ctx, 0.92 * rim * Math.cos(a), top + 1.65 * Math.max(0.08, top - dip) * Math.sin(a), 0.05 + 0.025 * chance(i, 6), i % 2 ? M.light : M.earth, M.edge, 0.01);
  }
  ctx.restore();
  // Tufts at the foot.
  ctx.strokeStyle = M.grass;
  ctx.lineWidth = 0.045;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const side of [-1, 1]) {
    for (const [dx, lean, tall] of [[0.04, -0.05, 0.13], [0.09, 0, 0.17], [0.14, 0.05, 0.12]]) {
      ctx.moveTo(side * (w / 2 - dx), -h / 2 + 0.02);
      ctx.lineTo(side * (w / 2 - dx + lean), -h / 2 + Math.min(tall, 0.6 * h));
    }
  }
  ctx.stroke();
}

/** Bits of earth that hop about on the rim. */
function paintClods(ctx: Ctx, w: number, h: number, signs: number, age: number): void {
  for (let i = 0; i < 6; i++) {
    const t = (age / 14 + chance(i, 5)) % 1;
    disc(ctx, (i / 5 - 0.5) * 0.66 * w, h / 2 + 0.03 + 0.5 * signs * t * (1 - t), 0.035, i % 2 ? M.light : M.earth, M.edge, 0.012);
  }
}

/** Snout first, then all of him down to the waist, with both hands on the rim. The rest is behind the mound. */
function paintMole(ctx: Ctx, w: number, h: number, out: number, signs: number, shadow: boolean): void {
  if (!out && !signs) return;
  const r = Math.min(0.32, 0.23 * w);
  // His snout shows before the rest of him.
  const y = h / 2 + (out ? -0.6 * r + 1.9 * r * out : -1.5 * r + 0.75 * r * Math.min(1, 1.6 * signs));
  if (shadow) {
    disc(ctx, 0, y, r, COLORS.shadow);
    return;
  }
  ctx.save();
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-r, y - 2.2 * r);
  ctx.lineTo(-r, y);
  ctx.arc(0, y, r, Math.PI, 0, true);
  ctx.lineTo(r, y - 2.2 * r);
  ctx.closePath();
  ctx.strokeStyle = M.furEdge;
  ctx.lineWidth = 0.08;
  ctx.stroke();
  ctx.fillStyle = M.fur;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, y - 0.95 * r, 0.6 * r, 0.75 * r, 0, 0, TAU);
  ctx.fillStyle = M.furLight;
  ctx.fill();
  // Eyes screwed up against the light.
  ctx.strokeStyle = P.cream;
  ctx.lineWidth = 0.13 * r;
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(side * 0.62 * r, y + 0.42 * r);
    ctx.lineTo(side * 0.36 * r, y + 0.32 * r);
  }
  ctx.stroke();
  // Pointing up while he only sniffs.
  const nose = y + (out ? 0.02 * r : 0.72 * r);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (const dy of [0.1, -0.12]) {
      ctx.moveTo(side * 0.4 * r, nose + dy * r);
      ctx.lineTo(side * 0.85 * r, nose + 1.9 * dy * r);
    }
    ctx.strokeStyle = 'rgba(255, 246, 227, 0.6)';
    ctx.lineWidth = 0.05 * r;
    ctx.stroke();
  }
  disc(ctx, 0, nose, 0.34 * r, M.pink, M.pinkEdge, 0.025);
  disc(ctx, -0.1 * r, nose + 0.1 * r, 0.09 * r, '#ffd6d8');
  if (out) {
    // Hands thrown up as he comes, wide and pink.
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 1.12 * r, y - 0.1 * r);
      ctx.scale(side, 1);
      ctx.rotate(-0.35);
      ctx.beginPath();
      for (const a of [-0.5, 0, 0.5, 1]) {
        ctx.moveTo(0, 0);
        ctx.lineTo(0.5 * r * Math.sin(a), 0.5 * r * Math.cos(a));
      }
      ctx.strokeStyle = M.pinkEdge;
      ctx.lineWidth = 0.34 * r;
      ctx.stroke();
      ctx.strokeStyle = M.pink;
      ctx.lineWidth = 0.18 * r;
      ctx.stroke();
      disc(ctx, 0, 0, 0.27 * r, M.pink);
      ctx.restore();
    }
  }
  ctx.restore();
}

/** Runs down until he comes, clockwise from the top. */
function paintDial(ctx: Ctx, r: number, left: number, soon: boolean): void {
  disc(ctx, 0, 0, r, M.edge);
  disc(ctx, 0, 0, r - 0.035, soon ? '#ffd9cf' : M.dial);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, r - 0.035, Math.PI / 2, Math.PI / 2 + TAU * Math.min(0.9999, left), false);
  ctx.closePath();
  ctx.fillStyle = soon ? M.soon : M.left;
  ctx.fill();
}

/** Before anything moves: how he would throw a hen. */
export function paintMoleDots(ctx: Ctx, game: Game): void {
  for (const m of game.moles?.moles ?? []) {
    // Not on the sheet with the pictures of all pieces.
    if (!m.def.fixed) continue;
    const dots: Vec[] = moleDots(m, game.world.getGravity().y);
    dots.forEach(([x, y], i) => disc(ctx, x, y, 0.085 - 0.006 * i, COLORS.ink, COLORS.inkEdge, 0.035));
  }
}

